import axios from "axios";
import crypto from "crypto";
import { pool } from "../db";
import * as microsoft from "../middleware/microsoftHandler";
import * as microsoftRepo from "../repositories/microsoft.repository";

export const getAuthUrl = (req: any) => {
  const stateData = {
    userId: req.body.userId || req.query.userId,
    email: req.body.email || req.query.email,
  };

  const encodedState = Buffer.from(JSON.stringify(stateData)).toString(
    "base64",
  );

  const params = new URLSearchParams({
    client_id: process.env.MS_CLIENT_ID || "",
    response_type: "code",
    redirect_uri: process.env.MS_REDIRECT_URI || "",
    response_mode: "query",
    scope: "offline_access Files.ReadWrite User.Read",
    state: encodedState
  });

  return `https://login.microsoftonline.com/common/oauth2/v2.0/authorize?${params.toString()}`;
};

export const handleCallback = async (req: any) => {
  try {
    console.log("Handling Microsoft OAuth callback with query:", req.query);
    const code = req.query.code;
    const state = req.query.state;

    if (!code) {
      throw new Error("Authorization code missing in callback");
    }

    if (!state) {
      throw new Error("State missing in callback");
    }

    const decoded = JSON.parse(Buffer.from(state, "base64").toString("utf8"));
    const userId = decoded.userId;
    const email = decoded.email;

    console.log("User from state:", userId, email);

    const response = await axios.post(
      "https://login.microsoftonline.com/common/oauth2/v2.0/token",
      new URLSearchParams({
        client_id: process.env.MS_CLIENT_ID || "",
        client_secret: process.env.MS_CLIENT_SECRET || "",
        grant_type: "authorization_code",
        code,
        redirect_uri: process.env.MS_REDIRECT_URI || "",
      }),
      {
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
      },
    );

    console.log(response.data, "data check");
    const { access_token, refresh_token, expires_in } = response.data;

    await microsoftRepo.insertMicrosoftIntegrationSP(
      userId,
      userId,
      email,
      access_token,
      refresh_token,
      new Date(Date.now() + expires_in * 1000),
      true
    );
    return true;
  } catch (error) {
    console.error("Error handling Microsoft OAuth callback:", error);
    throw error;
  }
};

export const getStatus = async (req: any) => {
  const token = await microsoft.ensureMicrosoftConnection(req);
  console.log("Microsoft integration status for user", req.params.userId, ":", token);

  return {
    success: true,
    error: false,
    access_token: token.access_token,
    is_expired: token.is_expired
  };
};

export const disconnect = async (req: any) => {
  try {
    const { userId } = req.params;

    if (!userId) {
      return {
        success: false,
        error: true,
        message: "userId is required",
      };
    }

    const tokenData = await microsoftRepo.getMicrosoftIntegrationSP(userId);

    if (!tokenData || tokenData.length === 0) {
      return {
        success: true,
        error: false,
        is_connected: false,
        value: 0,
      };
    }

    const token = tokenData[0];
    const now = new Date();
    const expiresAt = new Date(token.expires_at);

    if (now > expiresAt) {
      await microsoftRepo.disconnectMicrosoftIntegrationSP(userId);

      return {
        success: true,
        error: false,
        is_connected: false,
        value: -1,
      };
    }

    return {
      success: true,
      error: false,
      is_connected: true,
      value: 1,
    };

  } catch (error: any) {
    console.error("Error in disconnect:", error);

    return {
      success: false,
      error: true,
      message: error.message,
    };
  }
};

export const getGuideStatus = async (req: any) => {

  const guideId = req.params.guideId;
  const userId = req.params.userId;

  const guide = await microsoftRepo.getMicrosoftGuideByGuideAndUserSP(
    guideId,
    userId
  );
  console.log(guide, "guide check");
  if (!guide) {
    throw new Error("Guide not found");
  }

  const now = new Date();
  const lastCheck = guide.last_synced_at
    ? new Date(guide.last_synced_at)
    : null;

  if (
    lastCheck &&
    now.getTime() - lastCheck.getTime() < 120000 &&
    guide.sync_status === "in_sync"
  ) {
    console.log("check 1");
    return {
      success: true,
      error: false,
      status: "in_sync",
      cached: true
    };
  }

  const token = await microsoft.ensureMicrosoftConnection(req);

  console.log(token.access_token, "token check");
  console.log(guide.drive_item_id, "drive item id check");

  const graphRes = await axios.get(
    `https://graph.microsoft.com/v1.0/me/drive/items/${guide.drive_item_id}`,
    {
      headers: {
        Authorization: `Bearer ${token.access_token}`,
      },
    }
  );
  console.log(graphRes, "graph res check");
  const metadata = graphRes.data;

  /**
   * Compare eTag
   */

  if (metadata.eTag !== guide.last_known_etag) {

    // await repo.updateGuideSyncStatus(
    //   guideId,
    //   userId,
    //   "external_updated"
    // );

    return {
      success: true,
      error: false,
      status: "external_updated",
      lastModified: metadata.lastModifiedDateTime
    };
  }

  // await repo.updateLastSyncCheck(guideId, userId);

  return {
    success: true,
    error: false,
    status: "in_sync"
  };
};

export const syncGuide = async (req: any) => {

  const guideId = req.params.guideId;
  const userId = req.params.userId;

  const guide = await microsoftRepo.getMicrosoftGuideByGuideAndUserSP(
    guideId,
    userId
  );
  console.log(guide, "guide check");

  if (!guide) {
    throw new Error("Guide not found");
  }

  const token = await microsoft.ensureMicrosoftConnection(req);

  /**
   * Get latest metadata
   */

  const graphRes = await axios.get(
    `https://graph.microsoft.com/v1.0/me/drive/items/${guide.drive_item_id}`,
    {
      headers: {
        Authorization: `Bearer ${token.access_token}`,
      },
    }
  );

  const metadata = graphRes.data;

  /**
   * Download latest docx
   */

  const downloadUrl = metadata["@microsoft.graph.downloadUrl"];

  const fileRes = await axios.get(downloadUrl, {
    responseType: "arraybuffer",
  });
  console.log("file res check", fileRes);

  const buffer = Buffer.from(fileRes.data);
  const driveVersion = fileRes.headers['microsoftsharepointteamservices'];
  console.log(buffer, "buffer check");
  const lastExternalModified = guide.lastModifiedDateTime
  ? new Date(guide.lastModifiedDateTime)
  : null;
  /**
   * Update DB metadata
   */

  await microsoftRepo.insertMicrosoftGuideDetailsSP(
    guideId,
    userId,
    guide.drive_item_id,
    guide.drive_web_url,
    guide.drive_parent_id,
    guide.drive_name,
    fileRes.headers.etag?.split(",")[1]?.replace('"', "") ?? null,
    1,
    "in_sync",
    fileRes.headers.etag,
    new Date(),
    lastExternalModified,
    metadata.size,
    metadata.file?.hashes?.quickXorHash ?? null
  );

  return {
    status: "synced",
    fileSize: metadata.size
  };
};







