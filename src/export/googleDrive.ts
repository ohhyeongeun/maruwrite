/**
 * Zero-Backend Google Drive Direct Backup / Restore (OAuth2 Token Flow).
 * Connects directly from the browser to Google Drive REST v3 API without any developer server.
 */

const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const BACKUP_FILE_NAME = 'maruwrite-workspace-backup.json';
const GDRIVE_STATE_KEY = 'maruwrite_gdrive_oauth_state';

function randomHexState(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function buildGoogleOAuthUrl(clientId: string): string {
  const redirectUri = `${window.location.origin}${window.location.pathname}`;
  const state = randomHexState();
  sessionStorage.setItem(GDRIVE_STATE_KEY, state);
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'token',
    scope: DRIVE_SCOPE,
    include_granted_scopes: 'true',
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export function extractGoogleTokenFromHash(): string | null {
  const hash = window.location.hash;
  if (!hash || !hash.includes('access_token=')) return null;
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const expectedState = sessionStorage.getItem(GDRIVE_STATE_KEY);
  sessionStorage.removeItem(GDRIVE_STATE_KEY);
  // Always strip access_token from URL hash immediately to prevent history/referer leakage
  history.replaceState(null, '', window.location.pathname + window.location.search);
  if (!expectedState || params.get('state') !== expectedState) {
    return null;
  }
  return params.get('access_token');
}

export async function backupWorkspaceToDrive(
  accessToken: string,
  workspaceJson: string
): Promise<{ fileId: string; updated: boolean }> {
  // Check if backup file already exists
  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
      `name='${BACKUP_FILE_NAME}' and trashed=false`
    )}&fields=files(id,name)`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!searchRes.ok) throw new Error(`Google Drive 조회 실패 (${searchRes.status})`);
  const searchData = (await searchRes.json()) as { files?: Array<{ id: string }> };
  const existingId = searchData.files?.[0]?.id;

  if (existingId) {
    const updateRes = await fetch(
      `https://www.googleapis.com/upload/drive/v3/files/${existingId}?uploadType=media`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: workspaceJson,
      }
    );
    if (!updateRes.ok) throw new Error(`Google Drive 백업 업데이트 실패 (${updateRes.status})`);
    return { fileId: existingId, updated: true };
  }

  const boundary = 'maruwrite_multipart_boundary';
  const metadata = JSON.stringify({
    name: BACKUP_FILE_NAME,
    mimeType: 'application/json',
  });
  const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${workspaceJson}\r\n--${boundary}--`;

  const createRes = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    }
  );
  if (!createRes.ok) throw new Error(`Google Drive 백업 생성 실패 (${createRes.status})`);
  const created = (await createRes.json()) as { id: string };
  return { fileId: created.id, updated: false };
}

export async function restoreWorkspaceFromDrive(accessToken: string): Promise<string> {
  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
      `name='${BACKUP_FILE_NAME}' and trashed=false`
    )}&fields=files(id,name)`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!searchRes.ok) throw new Error(`Google Drive 조회 실패 (${searchRes.status})`);
  const searchData = (await searchRes.json()) as { files?: Array<{ id: string }> };
  const fileId = searchData.files?.[0]?.id;
  if (!fileId) throw new Error('Google Drive에 저장된 MaruWrite 백업 파일이 없습니다.');

  const dlRes = await fetch(
    `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!dlRes.ok) throw new Error(`Google Drive 다운로드 실패 (${dlRes.status})`);
  return dlRes.text();
}
