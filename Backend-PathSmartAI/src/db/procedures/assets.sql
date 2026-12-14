CREATE TABLE IF NOT EXISTS tbl_asset_drives (
    drive_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id UUID NOT NULL,
    product_id UUID NULL,
    drive_name VARCHAR(255) NOT NULL,
    drive_description TEXT NULL,
    drive_icon VARCHAR(255) NULL,
    order_no INTEGER DEFAULT 0,
    created_by UUID NOT NULL,
    created_date TIMESTAMPTZ DEFAULT NOW(),
    modified_by UUID NULL,
    modified_date TIMESTAMPTZ NULL,
    is_active BOOLEAN DEFAULT TRUE
);

CREATE INDEX IF NOT EXISTS idx_asset_drives_workspace ON tbl_asset_drives(workspace_id);
CREATE INDEX IF NOT EXISTS idx_asset_drives_product ON tbl_asset_drives(product_id);
CREATE INDEX IF NOT EXISTS idx_asset_drives_ws_product ON tbl_asset_drives(workspace_id, product_id);
CREATE INDEX IF NOT EXISTS idx_asset_drives_active ON tbl_asset_drives(is_active);

CREATE UNIQUE INDEX IF NOT EXISTS uq_asset_drives_name_ws_product
ON tbl_asset_drives(workspace_id, COALESCE(product_id, '00000000-0000-0000-0000-000000000000'), drive_name)
WHERE is_active = TRUE;

CREATE TABLE IF NOT EXISTS tbl_asset_folders (
    folder_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id UUID NOT NULL,
    product_id UUID NULL,
    drive_id UUID NULL,
    parent_folder_id UUID NULL,
    folder_name VARCHAR(255) NOT NULL,
    folder_description TEXT NULL,
    folder_level INTEGER DEFAULT 0,
    order_no INTEGER DEFAULT 0,
    created_by UUID NOT NULL,
    created_date TIMESTAMPTZ DEFAULT NOW(),
    modified_by UUID NULL,
    modified_date TIMESTAMPTZ NULL,
    is_active BOOLEAN DEFAULT TRUE
);

CREATE INDEX IF NOT EXISTS idx_asset_folders_workspace ON tbl_asset_folders(workspace_id);
CREATE INDEX IF NOT EXISTS idx_asset_folders_product ON tbl_asset_folders(product_id);
CREATE INDEX IF NOT EXISTS idx_asset_folders_drive ON tbl_asset_folders(drive_id);
CREATE INDEX IF NOT EXISTS idx_asset_folders_parent ON tbl_asset_folders(parent_folder_id);
CREATE INDEX IF NOT EXISTS idx_asset_folders_active ON tbl_asset_folders(is_active);

CREATE UNIQUE INDEX IF NOT EXISTS uq_asset_folders_name_parent
ON tbl_asset_folders(COALESCE(parent_folder_id, '00000000-0000-0000-0000-000000000000'), folder_name)
WHERE is_active = TRUE;

CREATE TABLE IF NOT EXISTS tbl_asset_details (
    asset_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id UUID NOT NULL,
    product_id UUID NULL,
    drive_id UUID NULL,
    folder_id UUID NULL,
    asset_name VARCHAR(255) NOT NULL,
    asset_description TEXT NULL,
    original_file_name VARCHAR(500) NOT NULL,
    stored_file_name VARCHAR(500) NOT NULL,
    asset_type VARCHAR(50) NOT NULL,
    mime_type VARCHAR(150) NOT NULL,
    file_extension VARCHAR(30) NULL,
    file_size BIGINT NOT NULL,
    storage_path TEXT NOT NULL,
    file_url TEXT NULL,
    thumbnail_path TEXT NULL,
    checksum VARCHAR(128) NULL,
    metadata JSONB NULL,
    created_by UUID NOT NULL,
    created_date TIMESTAMPTZ DEFAULT NOW(),
    modified_by UUID NULL,
    modified_date TIMESTAMPTZ NULL,
    is_active BOOLEAN DEFAULT TRUE
);

CREATE INDEX IF NOT EXISTS idx_asset_details_workspace ON tbl_asset_details(workspace_id);
CREATE INDEX IF NOT EXISTS idx_asset_details_product ON tbl_asset_details(product_id);
CREATE INDEX IF NOT EXISTS idx_asset_details_drive ON tbl_asset_details(drive_id);
CREATE INDEX IF NOT EXISTS idx_asset_details_folder ON tbl_asset_details(folder_id);
CREATE INDEX IF NOT EXISTS idx_asset_details_type ON tbl_asset_details(asset_type);
CREATE INDEX IF NOT EXISTS idx_asset_details_mime ON tbl_asset_details(mime_type);
CREATE INDEX IF NOT EXISTS idx_asset_details_created ON tbl_asset_details(created_date);
CREATE INDEX IF NOT EXISTS idx_asset_details_checksum ON tbl_asset_details(checksum);
CREATE INDEX IF NOT EXISTS idx_asset_details_active ON tbl_asset_details(is_active);

-- DRIVE PROCEDURES

CREATE OR REPLACE PROCEDURE sp_create_asset_drive(
    p_workspace_id UUID,
    p_product_id UUID,
    p_drive_name VARCHAR(255),
    p_drive_description TEXT,
    p_drive_icon VARCHAR(255),
    p_order_no INTEGER,
    p_created_by UUID,
    INOUT o_drive_id UUID DEFAULT NULL
)
LANGUAGE plpgsql AS $$
DECLARE v_exists INT;
BEGIN
    SELECT COUNT(*) INTO v_exists
    FROM tbl_asset_drives
    WHERE workspace_id = p_workspace_id
      AND COALESCE(product_id, '00000000-0000-0000-0000-000000000000') = COALESCE(p_product_id, '00000000-0000-0000-0000-000000000000')
      AND drive_name = p_drive_name
      AND is_active = TRUE;
    IF v_exists > 0 THEN RAISE EXCEPTION 'DRIVE_NAME_EXISTS'; END IF;
    INSERT INTO tbl_asset_drives (workspace_id, product_id, drive_name, drive_description, drive_icon, order_no, created_by)
    VALUES (p_workspace_id, p_product_id, p_drive_name, p_drive_description, p_drive_icon, p_order_no, p_created_by)
    RETURNING drive_id INTO o_drive_id;
END;
$$;

CREATE OR REPLACE PROCEDURE sp_get_asset_drives(
    p_workspace_id UUID,
    p_product_id UUID,
    p_search TEXT,
    p_sort_by TEXT,
    p_sort_order TEXT,
    p_page INTEGER,
    p_limit INTEGER,
    INOUT o_result JSONB DEFAULT NULL,
    OUT o_total INTEGER DEFAULT 0
)
LANGUAGE plpgsql AS $$
DECLARE v_offset INTEGER; v_sort_col TEXT; v_sort_dir TEXT;
BEGIN
    v_offset := (p_page - 1) * p_limit;
    v_sort_col := COALESCE(p_sort_by, 'created_date');
    v_sort_dir := CASE WHEN UPPER(COALESCE(p_sort_order, 'DESC')) = 'ASC' THEN 'ASC' ELSE 'DESC' END;
    IF v_sort_col NOT IN ('drive_name', 'order_no', 'created_date', 'modified_date') THEN v_sort_col := 'created_date'; END IF;
    SELECT COUNT(*) INTO o_total
    FROM tbl_asset_drives
    WHERE is_active = TRUE
      AND (p_workspace_id IS NULL OR workspace_id = p_workspace_id)
      AND (p_product_id IS NULL OR product_id = p_product_id)
      AND (p_search IS NULL OR p_search = '' OR drive_name ILIKE '%' || p_search || '%');
    SELECT jsonb_agg(t) INTO o_result FROM (
        SELECT * FROM tbl_asset_drives
        WHERE is_active = TRUE
          AND (p_workspace_id IS NULL OR workspace_id = p_workspace_id)
          AND (p_product_id IS NULL OR product_id = p_product_id)
          AND (p_search IS NULL OR p_search = '' OR drive_name ILIKE '%' || p_search || '%')
        ORDER BY CASE WHEN v_sort_dir = 'ASC' AND v_sort_col = 'drive_name' THEN drive_name END ASC,
                 CASE WHEN v_sort_dir = 'DESC' AND v_sort_col = 'drive_name' THEN drive_name END DESC,
                 CASE WHEN v_sort_dir = 'ASC' AND v_sort_col = 'order_no' THEN order_no END ASC,
                 CASE WHEN v_sort_dir = 'DESC' AND v_sort_col = 'order_no' THEN order_no END DESC,
                 CASE WHEN v_sort_dir = 'ASC' AND v_sort_col = 'created_date' THEN created_date END ASC,
                 CASE WHEN v_sort_dir = 'DESC' AND v_sort_col = 'created_date' THEN created_date END DESC,
                 CASE WHEN v_sort_dir = 'ASC' AND v_sort_col = 'modified_date' THEN modified_date END ASC,
                 CASE WHEN v_sort_dir = 'DESC' AND v_sort_col = 'modified_date' THEN modified_date END DESC
        OFFSET v_offset LIMIT p_limit
    ) t;
    IF o_result IS NULL THEN o_result := '[]'::jsonb; END IF;
END;
$$;

CREATE OR REPLACE PROCEDURE sp_get_asset_drive_by_id(
    p_drive_id UUID,
    INOUT o_result JSONB DEFAULT NULL
)
LANGUAGE plpgsql AS $$
DECLARE v_asset_count INTEGER; v_folder_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO v_asset_count FROM tbl_asset_details WHERE drive_id = p_drive_id AND is_active = TRUE;
    SELECT COUNT(*) INTO v_folder_count FROM tbl_asset_folders WHERE drive_id = p_drive_id AND is_active = TRUE;
    SELECT row_to_json(t)::jsonb INTO o_result FROM (
        SELECT d.*, v_asset_count AS asset_count, v_folder_count AS folder_count
        FROM tbl_asset_drives d WHERE d.drive_id = p_drive_id
    ) t;
END;
$$;

CREATE OR REPLACE PROCEDURE sp_update_asset_drive(
    p_drive_id UUID,
    p_drive_name VARCHAR(255),
    p_drive_description TEXT,
    p_drive_icon VARCHAR(255),
    p_order_no INTEGER,
    p_modified_by UUID
)
LANGUAGE plpgsql AS $$
DECLARE v_exists INT; v_cur_ws UUID; v_cur_prod UUID;
BEGIN
    SELECT workspace_id, product_id INTO v_cur_ws, v_cur_prod FROM tbl_asset_drives WHERE drive_id = p_drive_id;
    SELECT COUNT(*) INTO v_exists
    FROM tbl_asset_drives
    WHERE workspace_id = v_cur_ws AND COALESCE(product_id, '00000000-0000-0000-0000-000000000000') = COALESCE(v_cur_prod, '00000000-0000-0000-0000-000000000000')
      AND drive_name = p_drive_name AND drive_id != p_drive_id AND is_active = TRUE;
    IF v_exists > 0 THEN RAISE EXCEPTION 'DRIVE_NAME_EXISTS'; END IF;
    UPDATE tbl_asset_drives
    SET drive_name = COALESCE(p_drive_name, drive_name), drive_description = COALESCE(p_drive_description, drive_description),
        drive_icon = COALESCE(p_drive_icon, drive_icon), order_no = COALESCE(p_order_no, order_no),
        modified_by = p_modified_by, modified_date = NOW()
    WHERE drive_id = p_drive_id;
END;
$$;

CREATE OR REPLACE PROCEDURE sp_delete_asset_drive(
    p_drive_id UUID,
    p_modified_by UUID
)
LANGUAGE plpgsql AS $$
DECLARE v_child_folders INT; v_child_assets INT;
BEGIN
    SELECT COUNT(*) INTO v_child_folders FROM tbl_asset_folders WHERE drive_id = p_drive_id AND is_active = TRUE;
    SELECT COUNT(*) INTO v_child_assets FROM tbl_asset_details WHERE drive_id = p_drive_id AND is_active = TRUE;
    IF v_child_folders > 0 OR v_child_assets > 0 THEN RAISE EXCEPTION 'DRIVE_HAS_CHILDREN'; END IF;
    UPDATE tbl_asset_drives SET is_active = FALSE, modified_by = p_modified_by, modified_date = NOW()
    WHERE drive_id = p_drive_id;
END;
$$;

-- FOLDER PROCEDURES

CREATE OR REPLACE PROCEDURE sp_create_asset_folder(
    p_workspace_id UUID,
    p_product_id UUID,
    p_drive_id UUID,
    p_parent_folder_id UUID,
    p_folder_name VARCHAR(255),
    p_folder_description TEXT,
    p_created_by UUID,
    INOUT o_folder_id UUID DEFAULT NULL
)
LANGUAGE plpgsql AS $$
DECLARE v_parent_level INTEGER; v_level INTEGER; v_exists INT;
BEGIN
    IF p_parent_folder_id IS NOT NULL THEN
        SELECT folder_level INTO v_parent_level FROM tbl_asset_folders
        WHERE folder_id = p_parent_folder_id AND is_active = TRUE;
        IF NOT FOUND THEN RAISE EXCEPTION 'PARENT_FOLDER_NOT_FOUND'; END IF;
        v_level := v_parent_level + 1;
    ELSE
        v_level := 0;
    END IF;
    SELECT COUNT(*) INTO v_exists
    FROM tbl_asset_folders
    WHERE COALESCE(parent_folder_id, '00000000-0000-0000-0000-000000000000') = COALESCE(p_parent_folder_id, '00000000-0000-0000-0000-000000000000')
      AND folder_name = p_folder_name AND is_active = TRUE;
    IF v_exists > 0 THEN RAISE EXCEPTION 'FOLDER_NAME_EXISTS'; END IF;
    INSERT INTO tbl_asset_folders (workspace_id, product_id, drive_id, parent_folder_id, folder_name, folder_description, folder_level, created_by)
    VALUES (p_workspace_id, p_product_id, p_drive_id, p_parent_folder_id, p_folder_name, p_folder_description, v_level, p_created_by)
    RETURNING folder_id INTO o_folder_id;
END;
$$;

CREATE OR REPLACE PROCEDURE sp_get_asset_folders(
    p_drive_id UUID,
    p_parent_folder_id UUID,
    p_search TEXT,
    p_sort_by TEXT,
    p_sort_order TEXT,
    INOUT o_result JSONB DEFAULT NULL
)
LANGUAGE plpgsql AS $$
DECLARE v_sort_col TEXT; v_sort_dir TEXT;
BEGIN
    v_sort_col := COALESCE(p_sort_by, 'folder_name');
    v_sort_dir := CASE WHEN UPPER(COALESCE(p_sort_order, 'ASC')) = 'DESC' THEN 'DESC' ELSE 'ASC' END;
    IF v_sort_col NOT IN ('folder_name', 'order_no', 'folder_level', 'created_date') THEN v_sort_col := 'folder_name'; END IF;
    SELECT jsonb_agg(t) INTO o_result FROM (
        SELECT f.*,
            (SELECT COUNT(*) FROM tbl_asset_folders WHERE parent_folder_id = f.folder_id AND is_active = TRUE) AS child_folder_count,
            (SELECT COUNT(*) FROM tbl_asset_details WHERE folder_id = f.folder_id AND is_active = TRUE) AS asset_count
        FROM tbl_asset_folders f
        WHERE f.is_active = TRUE AND (p_drive_id IS NULL OR f.drive_id = p_drive_id)
          AND ((p_parent_folder_id IS NULL AND f.parent_folder_id IS NULL) OR f.parent_folder_id = p_parent_folder_id)
          AND (p_search IS NULL OR p_search = '' OR f.folder_name ILIKE '%' || p_search || '%')
        ORDER BY CASE WHEN v_sort_dir = 'ASC' AND v_sort_col = 'folder_name' THEN f.folder_name END ASC,
                 CASE WHEN v_sort_dir = 'DESC' AND v_sort_col = 'folder_name' THEN f.folder_name END DESC,
                 CASE WHEN v_sort_dir = 'ASC' AND v_sort_col = 'order_no' THEN f.order_no END ASC,
                 CASE WHEN v_sort_dir = 'DESC' AND v_sort_col = 'order_no' THEN f.order_no END DESC,
                 CASE WHEN v_sort_dir = 'ASC' AND v_sort_col = 'folder_level' THEN f.folder_level END ASC,
                 CASE WHEN v_sort_dir = 'DESC' AND v_sort_col = 'folder_level' THEN f.folder_level END DESC,
                 CASE WHEN v_sort_dir = 'ASC' AND v_sort_col = 'created_date' THEN f.created_date END ASC,
                 CASE WHEN v_sort_dir = 'DESC' AND v_sort_col = 'created_date' THEN f.created_date END DESC
    ) t;
    IF o_result IS NULL THEN o_result := '[]'::jsonb; END IF;
END;
$$;

CREATE OR REPLACE PROCEDURE sp_get_asset_folder_by_id(
    p_folder_id UUID,
    INOUT o_result JSONB DEFAULT NULL
)
LANGUAGE plpgsql AS $$
DECLARE v_child_folders INT; v_child_assets INT;
BEGIN
    SELECT COUNT(*) INTO v_child_folders FROM tbl_asset_folders WHERE parent_folder_id = p_folder_id AND is_active = TRUE;
    SELECT COUNT(*) INTO v_child_assets FROM tbl_asset_details WHERE folder_id = p_folder_id AND is_active = TRUE;
    SELECT row_to_json(t)::jsonb INTO o_result FROM (
        SELECT f.*, v_child_folders AS child_folder_count, v_child_assets AS asset_count
        FROM tbl_asset_folders f WHERE f.folder_id = p_folder_id
    ) t;
END;
$$;

CREATE OR REPLACE PROCEDURE sp_update_asset_folder(
    p_folder_id UUID,
    p_folder_name VARCHAR(255),
    p_folder_description TEXT,
    p_order_no INTEGER,
    p_modified_by UUID
)
LANGUAGE plpgsql AS $$
DECLARE v_parent_id UUID; v_exists INT;
BEGIN
    SELECT parent_folder_id INTO v_parent_id FROM tbl_asset_folders WHERE folder_id = p_folder_id;
    SELECT COUNT(*) INTO v_exists
    FROM tbl_asset_folders
    WHERE COALESCE(parent_folder_id, '00000000-0000-0000-0000-000000000000') = COALESCE(v_parent_id, '00000000-0000-0000-0000-000000000000')
      AND folder_name = p_folder_name AND folder_id != p_folder_id AND is_active = TRUE;
    IF v_exists > 0 THEN RAISE EXCEPTION 'FOLDER_NAME_EXISTS'; END IF;
    UPDATE tbl_asset_folders
    SET folder_name = COALESCE(p_folder_name, folder_name), folder_description = COALESCE(p_folder_description, folder_description),
        order_no = COALESCE(p_order_no, order_no), modified_by = p_modified_by, modified_date = NOW()
    WHERE folder_id = p_folder_id;
END;
$$;

CREATE OR REPLACE PROCEDURE sp_delete_asset_folder(
    p_folder_id UUID,
    p_modified_by UUID
)
LANGUAGE plpgsql AS $$
DECLARE v_child_folders INT; v_child_assets INT;
BEGIN
    SELECT COUNT(*) INTO v_child_folders FROM tbl_asset_folders WHERE parent_folder_id = p_folder_id AND is_active = TRUE;
    SELECT COUNT(*) INTO v_child_assets FROM tbl_asset_details WHERE folder_id = p_folder_id AND is_active = TRUE;
    IF v_child_folders > 0 OR v_child_assets > 0 THEN RAISE EXCEPTION 'FOLDER_HAS_CHILDREN'; END IF;
    UPDATE tbl_asset_folders SET is_active = FALSE, modified_by = p_modified_by, modified_date = NOW()
    WHERE folder_id = p_folder_id;
END;
$$;

-- ASSET PROCEDURES

CREATE OR REPLACE PROCEDURE sp_create_asset(
    p_workspace_id UUID,
    p_product_id UUID,
    p_drive_id UUID,
    p_folder_id UUID,
    p_asset_name VARCHAR(255),
    p_asset_description TEXT,
    p_original_file_name VARCHAR(500),
    p_stored_file_name VARCHAR(500),
    p_asset_type VARCHAR(50),
    p_mime_type VARCHAR(150),
    p_file_extension VARCHAR(30),
    p_file_size BIGINT,
    p_storage_path TEXT,
    p_file_url TEXT,
    p_thumbnail_path TEXT,
    p_checksum VARCHAR(128),
    p_metadata JSONB,
    p_created_by UUID,
    INOUT o_asset_id UUID DEFAULT NULL
)
LANGUAGE plpgsql AS $$
BEGIN
    IF p_folder_id IS NOT NULL THEN
        IF NOT EXISTS (SELECT 1 FROM tbl_asset_folders WHERE folder_id = p_folder_id AND workspace_id = p_workspace_id
                       AND (p_product_id IS NULL OR product_id = p_product_id) AND (p_drive_id IS NULL OR drive_id = p_drive_id) AND is_active = TRUE) THEN
            RAISE EXCEPTION 'FOLDER_VALIDATION_FAILED';
        END IF;
    END IF;
    IF p_drive_id IS NOT NULL AND p_folder_id IS NULL THEN
        IF NOT EXISTS (SELECT 1 FROM tbl_asset_drives WHERE drive_id = p_drive_id AND workspace_id = p_workspace_id
                       AND (p_product_id IS NULL OR product_id = p_product_id) AND is_active = TRUE) THEN
            RAISE EXCEPTION 'DRIVE_VALIDATION_FAILED';
        END IF;
    END IF;
    INSERT INTO tbl_asset_details (workspace_id, product_id, drive_id, folder_id, asset_name, asset_description,
        original_file_name, stored_file_name, asset_type, mime_type, file_extension, file_size,
        storage_path, file_url, thumbnail_path, checksum, metadata, created_by)
    VALUES (p_workspace_id, p_product_id, p_drive_id, p_folder_id, p_asset_name, p_asset_description,
        p_original_file_name, p_stored_file_name, p_asset_type, p_mime_type, p_file_extension, p_file_size,
        p_storage_path, p_file_url, p_thumbnail_path, p_checksum, p_metadata, p_created_by)
    RETURNING asset_id INTO o_asset_id;
END;
$$;

CREATE OR REPLACE PROCEDURE sp_get_assets(
    p_workspace_id UUID,
    p_product_id UUID,
    p_drive_id UUID,
    p_folder_id UUID,
    p_asset_type VARCHAR(50),
    p_mime_type VARCHAR(150),
    p_search TEXT,
    p_sort_by TEXT,
    p_sort_order TEXT,
    p_page INTEGER,
    p_limit INTEGER,
    INOUT o_result JSONB DEFAULT NULL,
    OUT o_total INTEGER DEFAULT 0
)
LANGUAGE plpgsql AS $$
DECLARE v_offset INTEGER; v_sort_col TEXT; v_sort_dir TEXT;
BEGIN
    v_offset := (p_page - 1) * p_limit;
    v_sort_col := COALESCE(p_sort_by, 'created_date');
    v_sort_dir := CASE WHEN UPPER(COALESCE(p_sort_order, 'DESC')) = 'ASC' THEN 'ASC' ELSE 'DESC' END;
    IF v_sort_col NOT IN ('asset_name', 'asset_type', 'file_size', 'created_date', 'modified_date') THEN v_sort_col := 'created_date'; END IF;
    SELECT COUNT(*) INTO o_total
    FROM tbl_asset_details
    WHERE is_active = TRUE
      AND (p_workspace_id IS NULL OR workspace_id = p_workspace_id)
      AND (p_product_id IS NULL OR product_id = p_product_id)
      AND (p_drive_id IS NULL OR drive_id = p_drive_id)
      AND (p_folder_id IS NULL OR folder_id = p_folder_id)
      AND (p_asset_type IS NULL OR p_asset_type = '' OR asset_type = p_asset_type)
      AND (p_mime_type IS NULL OR p_mime_type = '' OR mime_type = p_mime_type)
      AND (p_search IS NULL OR p_search = '' OR asset_name ILIKE '%' || p_search || '%' OR original_file_name ILIKE '%' || p_search || '%');
    SELECT jsonb_agg(t) INTO o_result FROM (
        SELECT * FROM tbl_asset_details
        WHERE is_active = TRUE
          AND (p_workspace_id IS NULL OR workspace_id = p_workspace_id)
          AND (p_product_id IS NULL OR product_id = p_product_id)
          AND (p_drive_id IS NULL OR drive_id = p_drive_id)
          AND (p_folder_id IS NULL OR folder_id = p_folder_id)
          AND (p_asset_type IS NULL OR p_asset_type = '' OR asset_type = p_asset_type)
          AND (p_mime_type IS NULL OR p_mime_type = '' OR mime_type = p_mime_type)
          AND (p_search IS NULL OR p_search = '' OR asset_name ILIKE '%' || p_search || '%' OR original_file_name ILIKE '%' || p_search || '%')
        ORDER BY CASE WHEN v_sort_dir = 'ASC' AND v_sort_col = 'asset_name' THEN asset_name END ASC,
                 CASE WHEN v_sort_dir = 'DESC' AND v_sort_col = 'asset_name' THEN asset_name END DESC,
                 CASE WHEN v_sort_dir = 'ASC' AND v_sort_col = 'asset_type' THEN asset_type END ASC,
                 CASE WHEN v_sort_dir = 'DESC' AND v_sort_col = 'asset_type' THEN asset_type END DESC,
                 CASE WHEN v_sort_dir = 'ASC' AND v_sort_col = 'file_size' THEN file_size END ASC,
                 CASE WHEN v_sort_dir = 'DESC' AND v_sort_col = 'file_size' THEN file_size END DESC,
                 CASE WHEN v_sort_dir = 'ASC' AND v_sort_col = 'created_date' THEN created_date END ASC,
                 CASE WHEN v_sort_dir = 'DESC' AND v_sort_col = 'created_date' THEN created_date END DESC,
                 CASE WHEN v_sort_dir = 'ASC' AND v_sort_col = 'modified_date' THEN modified_date END ASC,
                 CASE WHEN v_sort_dir = 'DESC' AND v_sort_col = 'modified_date' THEN modified_date END DESC
        OFFSET v_offset LIMIT p_limit
    ) t;
    IF o_result IS NULL THEN o_result := '[]'::jsonb; END IF;
END;
$$;

CREATE OR REPLACE PROCEDURE sp_get_asset_by_id(
    p_asset_id UUID,
    INOUT o_result JSONB DEFAULT NULL
)
LANGUAGE plpgsql AS $$
BEGIN
    SELECT row_to_json(t)::jsonb INTO o_result FROM (
        SELECT a.*,
            COALESCE((SELECT row_to_json(d) FROM tbl_asset_drives d WHERE d.drive_id = a.drive_id), NULL) AS drive_info,
            COALESCE((SELECT row_to_json(f) FROM tbl_asset_folders f WHERE f.folder_id = a.folder_id), NULL) AS folder_info
        FROM tbl_asset_details a WHERE a.asset_id = p_asset_id
    ) t;
END;
$$;

CREATE OR REPLACE PROCEDURE sp_update_asset(
    p_asset_id UUID,
    p_asset_name VARCHAR(255),
    p_asset_description TEXT,
    p_modified_by UUID
)
LANGUAGE plpgsql AS $$
BEGIN
    UPDATE tbl_asset_details
    SET asset_name = COALESCE(p_asset_name, asset_name),
        asset_description = COALESCE(p_asset_description, asset_description),
        modified_by = p_modified_by, modified_date = NOW()
    WHERE asset_id = p_asset_id;
END;
$$;

CREATE OR REPLACE PROCEDURE sp_delete_asset(
    p_asset_id UUID,
    p_modified_by UUID
)
LANGUAGE plpgsql AS $$
BEGIN
    UPDATE tbl_asset_details SET is_active = FALSE, modified_by = p_modified_by, modified_date = NOW()
    WHERE asset_id = p_asset_id;
END;
$$;

CREATE OR REPLACE PROCEDURE sp_get_asset_file_info(
    p_asset_id UUID,
    INOUT o_result JSONB DEFAULT NULL
)
LANGUAGE plpgsql AS $$
BEGIN
    SELECT row_to_json(t)::jsonb INTO o_result FROM (
        SELECT asset_id, original_file_name, stored_file_name, storage_path, file_url, mime_type, file_extension, file_size
        FROM tbl_asset_details WHERE asset_id = p_asset_id AND is_active = TRUE
    ) t;
END;
$$;

-- ROOT ASSET / ROOT FOLDER PROCEDURES
-- Root assets live directly under the workspace (drive_id IS NULL AND folder_id IS NULL).
-- Root folders live directly under the workspace (drive_id IS NULL AND parent_folder_id IS NULL).

CREATE OR REPLACE PROCEDURE sp_get_root_assets(
    p_workspace_id UUID,
    p_product_id UUID,
    p_asset_type VARCHAR(50),
    p_mime_type VARCHAR(150),
    p_search TEXT,
    p_sort_by TEXT,
    p_sort_order TEXT,
    p_page INTEGER,
    p_limit INTEGER,
    INOUT o_result JSONB DEFAULT NULL,
    OUT o_total INTEGER DEFAULT 0
)
LANGUAGE plpgsql AS $$
DECLARE v_offset INTEGER; v_sort_col TEXT; v_sort_dir TEXT;
BEGIN
    v_offset := (p_page - 1) * p_limit;
    v_sort_col := COALESCE(p_sort_by, 'created_date');
    v_sort_dir := CASE WHEN UPPER(COALESCE(p_sort_order, 'DESC')) = 'ASC' THEN 'ASC' ELSE 'DESC' END;
    IF v_sort_col NOT IN ('asset_name', 'asset_type', 'file_size', 'created_date', 'modified_date') THEN v_sort_col := 'created_date'; END IF;
    SELECT COUNT(*) INTO o_total
    FROM tbl_asset_details
    WHERE is_active = TRUE
      AND (p_workspace_id IS NULL OR workspace_id = p_workspace_id)
      AND drive_id IS NULL AND folder_id IS NULL
      AND (p_product_id IS NULL OR product_id = p_product_id)
      AND (p_asset_type IS NULL OR p_asset_type = '' OR asset_type = p_asset_type)
      AND (p_mime_type IS NULL OR p_mime_type = '' OR mime_type = p_mime_type)
      AND (p_search IS NULL OR p_search = '' OR asset_name ILIKE '%' || p_search || '%' OR original_file_name ILIKE '%' || p_search || '%');
    SELECT jsonb_build_object(
        'items', COALESCE((
            SELECT jsonb_agg(t) FROM (
                SELECT * FROM tbl_asset_details
                WHERE is_active = TRUE
                  AND (p_workspace_id IS NULL OR workspace_id = p_workspace_id)
                  AND drive_id IS NULL AND folder_id IS NULL
                  AND (p_product_id IS NULL OR product_id = p_product_id)
                  AND (p_asset_type IS NULL OR p_asset_type = '' OR asset_type = p_asset_type)
                  AND (p_mime_type IS NULL OR p_mime_type = '' OR mime_type = p_mime_type)
                  AND (p_search IS NULL OR p_search = '' OR asset_name ILIKE '%' || p_search || '%' OR original_file_name ILIKE '%' || p_search || '%')
                ORDER BY CASE WHEN v_sort_dir = 'ASC' AND v_sort_col = 'asset_name' THEN asset_name END ASC,
                         CASE WHEN v_sort_dir = 'DESC' AND v_sort_col = 'asset_name' THEN asset_name END DESC,
                         CASE WHEN v_sort_dir = 'ASC' AND v_sort_col = 'asset_type' THEN asset_type END ASC,
                         CASE WHEN v_sort_dir = 'DESC' AND v_sort_col = 'asset_type' THEN asset_type END DESC,
                         CASE WHEN v_sort_dir = 'ASC' AND v_sort_col = 'file_size' THEN file_size END ASC,
                         CASE WHEN v_sort_dir = 'DESC' AND v_sort_col = 'file_size' THEN file_size END DESC,
                         CASE WHEN v_sort_dir = 'ASC' AND v_sort_col = 'created_date' THEN created_date END ASC,
                         CASE WHEN v_sort_dir = 'DESC' AND v_sort_col = 'created_date' THEN created_date END DESC,
                         CASE WHEN v_sort_dir = 'ASC' AND v_sort_col = 'modified_date' THEN modified_date END ASC,
                         CASE WHEN v_sort_dir = 'DESC' AND v_sort_col = 'modified_date' THEN modified_date END DESC
                OFFSET v_offset LIMIT p_limit
            ) t
        ), '[]'::jsonb),
        'pagination', jsonb_build_object(
            'page', p_page,
            'limit', p_limit,
            'totalRecords', o_total,
            'totalPages', GREATEST(CEIL(o_total::numeric / NULLIF(p_limit, 0))::int, 1),
            'hasNextPage', (p_page * p_limit) < o_total,
            'hasPreviousPage', p_page > 1
        )
    ) INTO o_result;
END;
$$;

CREATE OR REPLACE PROCEDURE sp_get_root_folders(
    p_workspace_id UUID,
    p_product_id UUID,
    p_search TEXT,
    p_sort_by TEXT,
    p_sort_order TEXT,
    p_page INTEGER,
    p_limit INTEGER,
    INOUT o_result JSONB DEFAULT NULL,
    OUT o_total INTEGER DEFAULT 0
)
LANGUAGE plpgsql AS $$
DECLARE v_offset INTEGER; v_sort_col TEXT; v_sort_dir TEXT;
BEGIN
    v_offset := (p_page - 1) * p_limit;
    v_sort_col := COALESCE(p_sort_by, 'folder_name');
    v_sort_dir := CASE WHEN UPPER(COALESCE(p_sort_order, 'ASC')) = 'DESC' THEN 'DESC' ELSE 'ASC' END;
    IF v_sort_col NOT IN ('folder_name', 'order_no', 'folder_level', 'created_date') THEN v_sort_col := 'folder_name'; END IF;
    SELECT COUNT(*) INTO o_total
    FROM tbl_asset_folders
    WHERE is_active = TRUE
      AND (p_workspace_id IS NULL OR workspace_id = p_workspace_id)
      AND drive_id IS NULL AND parent_folder_id IS NULL
      AND (p_product_id IS NULL OR product_id = p_product_id)
      AND (p_search IS NULL OR p_search = '' OR folder_name ILIKE '%' || p_search || '%');
    SELECT jsonb_build_object(
        'items', COALESCE((
            SELECT jsonb_agg(t) FROM (
                SELECT f.*,
                    (SELECT COUNT(*) FROM tbl_asset_folders WHERE parent_folder_id = f.folder_id AND is_active = TRUE) AS child_folder_count,
                    (SELECT COUNT(*) FROM tbl_asset_details WHERE folder_id = f.folder_id AND is_active = TRUE) AS asset_count
                FROM tbl_asset_folders f
                WHERE f.is_active = TRUE
                  AND (p_workspace_id IS NULL OR f.workspace_id = p_workspace_id)
                  AND f.drive_id IS NULL AND f.parent_folder_id IS NULL
                  AND (p_product_id IS NULL OR f.product_id = p_product_id)
                  AND (p_search IS NULL OR p_search = '' OR f.folder_name ILIKE '%' || p_search || '%')
                ORDER BY CASE WHEN v_sort_dir = 'ASC' AND v_sort_col = 'folder_name' THEN f.folder_name END ASC,
                         CASE WHEN v_sort_dir = 'DESC' AND v_sort_col = 'folder_name' THEN f.folder_name END DESC,
                         CASE WHEN v_sort_dir = 'ASC' AND v_sort_col = 'order_no' THEN f.order_no END ASC,
                         CASE WHEN v_sort_dir = 'DESC' AND v_sort_col = 'order_no' THEN f.order_no END DESC,
                         CASE WHEN v_sort_dir = 'ASC' AND v_sort_col = 'folder_level' THEN f.folder_level END ASC,
                         CASE WHEN v_sort_dir = 'DESC' AND v_sort_col = 'folder_level' THEN f.folder_level END DESC,
                         CASE WHEN v_sort_dir = 'ASC' AND v_sort_col = 'created_date' THEN f.created_date END ASC,
                         CASE WHEN v_sort_dir = 'DESC' AND v_sort_col = 'created_date' THEN f.created_date END DESC
                OFFSET v_offset LIMIT p_limit
            ) t
        ), '[]'::jsonb),
        'pagination', jsonb_build_object(
            'page', p_page,
            'limit', p_limit,
            'totalRecords', o_total,
            'totalPages', GREATEST(CEIL(o_total::numeric / NULLIF(p_limit, 0))::int, 1),
            'hasNextPage', (p_page * p_limit) < o_total,
            'hasPreviousPage', p_page > 1
        )
    ) INTO o_result;
END;
$$;
