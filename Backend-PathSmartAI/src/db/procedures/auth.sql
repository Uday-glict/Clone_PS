CREATE OR REPLACE FUNCTION users_insert(name TEXT, email TEXT, password_hash TEXT, secret_key TEXT)
RETURNS SETOF users AS $$
BEGIN
  RETURN QUERY INSERT INTO users(name, email, password_hash, secret_key) VALUES(name, email, password_hash, secret_key) RETURNING *;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION users_find_by_email(p_email TEXT)
RETURNS SETOF users AS $$
BEGIN
  RETURN QUERY SELECT * FROM users WHERE email = p_email LIMIT 1;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION login_history_insert(p_user_id UUID, p_email TEXT, p_success BOOLEAN, p_ip TEXT)
RETURNS SETOF login_history AS $$
BEGIN
  RETURN QUERY INSERT INTO login_history(user_id, email, success, ip) VALUES(p_user_id, p_email, p_success, p_ip) RETURNING *;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION login_history_by_user_id(p_user_id UUID)
RETURNS SETOF login_history AS $$
BEGIN
  RETURN QUERY SELECT * FROM login_history WHERE user_id = p_user_id ORDER BY logged_at DESC;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION login_history_by_email(p_email TEXT)
RETURNS SETOF login_history AS $$
BEGIN
  RETURN QUERY SELECT * FROM login_history WHERE email = p_email ORDER BY logged_at DESC;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE PROCEDURE public.usp_create_signup_user_sp(
  IN p_full_name TEXT,
  IN p_email TEXT,
  IN p_password TEXT,
  OUT o_user_id UUID,
  OUT o_secret_key TEXT
)
LANGUAGE plpgsql
AS $$
DECLARE
  v_exists INT;
  v_pass_hash TEXT;
  v_secret TEXT;
BEGIN
  SELECT COUNT(*) INTO v_exists FROM users WHERE email = LOWER(p_email);
  IF v_exists > 0 THEN
    RAISE EXCEPTION 'email_already_exists';
  END IF;

  v_pass_hash := crypt(p_password, gen_salt('bf'));

  v_secret := gen_random_uuid()::text || '-' || substring(md5(random()::text), 1, 12);

  INSERT INTO users(name, email, password_hash, secret_key)
  VALUES(p_full_name, LOWER(p_email), v_pass_hash, v_secret)
  RETURNING id INTO o_user_id;

  o_secret_key := v_secret;

  SELECT o_user_id, o_secret_key;
END;
$$;

CREATE OR REPLACE PROCEDURE public.usp_login_user_sp(
  IN p_email TEXT,
  IN p_password TEXT,
  IN p_device_info TEXT,
  IN p_ip_address TEXT,
  OUT o_user_id UUID,
  OUT o_token TEXT,
  OUT o_full_name TEXT
)
LANGUAGE plpgsql
AS $$
DECLARE
  v_rec users%ROWTYPE;
  v_valid BOOLEAN;
BEGIN
  SELECT * INTO v_rec FROM users WHERE email = LOWER(p_email);
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invalid_credentials';
  END IF;

  v_valid := (crypt(p_password, v_rec.password_hash) = v_rec.password_hash);
  IF NOT v_valid THEN
    RAISE EXCEPTION 'invalid_credentials';
  END IF;

  INSERT INTO login_history(user_id, email, success, ip)
  VALUES (v_rec.id, LOWER(p_email), TRUE, p_ip_address);

  o_token := gen_random_uuid()::text;
  o_user_id := v_rec.id;
  o_full_name := v_rec.name;

  SELECT o_user_id, o_token, o_full_name;
END;
$$;
