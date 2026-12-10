/**
 * Manages the connection to one Google Drive folder: sign in, make sure the backup folder
 * exists, upload files into it, list them and read them back.
 *
 * Uses the narrow `drive.file` scope, so the app only ever sees files and folders it created
 * itself, never the rest of the user's Drive. The access token lives in memory only (it expires
 * in about an hour; the next call signs in again); what is remembered on the device is the
 * client id and the folder (`vk.drive`).
 *
 * The network and the sign-in are injected (`fetchImpl`, `authorize`) so the class is testable offline.
 */
export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
const FOLDER_TYPE = 'application/vnd.google-apps.folder';

export class DriveError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.name = 'DriveError';
    this.status = status;
  }
}

/** Google Identity Services token flow: loads Google's script on demand and asks for a token. */
export function gisAuthorizer(clientId, { loadScript = loadGisScript } = {}) {
  return async ({ prompt = '' } = {}) => {
    await loadScript();
    return new Promise((resolve, reject) => {
      const client = globalThis.google.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: DRIVE_SCOPE,
        callback: (response) => (response.error ? reject(new DriveError(`Google sign-in failed: ${response.error_description ?? response.error}`)) : resolve(response.access_token)),
        error_callback: (error) => reject(new DriveError(`Google sign-in failed: ${error?.type ?? 'cancelled'}`)),
      });
      client.requestAccessToken({ prompt });
    });
  };
}

function loadGisScript() {
  if (globalThis.google?.accounts?.oauth2) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new DriveError('Could not reach Google. Check your connection.'));
    document.head.append(script);
  });
}

export class GoogleDrive {
  #token = null;

  /**
   * @param {object} options
   * @param {JsonStore} options.store          remembers `vk.drive` ({ clientId, folderId, folderName })
   * @param {Function}  [options.fetchImpl]    fetch
   * @param {Function}  [options.authorize]    () => Promise<accessToken>; defaults to Google Identity Services for the saved client id
   */
  constructor({ store, fetchImpl = (...args) => globalThis.fetch(...args), authorize = null, key = 'vk.drive' }) {
    this.store = store;
    this.fetch = fetchImpl;
    this.authorizeOverride = authorize;
    this.key = key;
  }

  get settings() {
    return { clientId: '', folderId: '', folderName: 'Volley Keeper backups', ...this.store.read(this.key, {}) };
  }

  #save(changes) {
    this.store.write(this.key, { ...this.settings, ...changes });
  }

  get clientId() {
    return this.settings.clientId;
  }

  get folderName() {
    return this.settings.folderName;
  }

  /** Needs a Google Cloud OAuth client id before anything can connect. */
  get isConfigured() {
    return Boolean(this.clientId);
  }

  /** A folder has been chosen or created, and this session has a token. */
  get isConnected() {
    return Boolean(this.#token);
  }

  get hasFolder() {
    return Boolean(this.settings.folderId);
  }

  configure({ clientId, folderName }) {
    const changes = {};
    if (clientId !== undefined) changes.clientId = String(clientId).trim();
    if (folderName !== undefined) changes.folderName = String(folderName).trim() || 'Volley Keeper backups';
    if (changes.clientId !== undefined && changes.clientId !== this.clientId) {
      changes.folderId = ''; // another Google project cannot see the old folder
      this.#token = null;
    }
    if (changes.folderName !== undefined && changes.folderName !== this.folderName) changes.folderId = '';
    this.#save(changes);
  }

  /** Sign in (a popup) and make sure the folder exists. Returns the folder id. */
  async connect() {
    if (!this.isConfigured) throw new DriveError('Enter your Google client id first.');
    await this.#authorize();
    return this.ensureFolder();
  }

  disconnect() {
    this.#token = null;
    this.#save({ folderId: '' });
  }

  async #authorize() {
    if (!this.isConfigured) throw new DriveError('Enter your Google client id first.');
    const authorize = this.authorizeOverride ?? gisAuthorizer(this.clientId);
    this.#token = await authorize();
    return this.#token;
  }

  /** One call to the API; signs in again once if the token is missing or expired. */
  async #call(url, init = {}, retry = true) {
    if (!this.#token) await this.#authorize();
    let response;
    try {
      response = await this.fetch(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${this.#token}` } });
    } catch {
      throw new DriveError('Could not reach Google Drive. Check your connection.');
    }
    if (response.status === 401 && retry) {
      this.#token = null;
      return this.#call(url, init, false);
    }
    if (!response.ok) {
      let detail = '';
      try {
        detail = (await response.json())?.error?.message ?? '';
      } catch {
        /* no body */
      }
      throw new DriveError(`Google Drive said ${response.status}${detail ? `: ${detail}` : ''}`, response.status);
    }
    return response;
  }

  /** The backup folder: the saved one if it still exists, else one with this name, else a new one. */
  async ensureFolder() {
    const { folderId, folderName } = this.settings;
    if (folderId) {
      try {
        const folder = await (await this.#call(`${API}/files/${folderId}?fields=id,trashed`)).json();
        if (!folder.trashed) return folderId;
      } catch (error) {
        if (error.status !== 404) throw error;
      }
    }
    const query = encodeURIComponent(`mimeType='${FOLDER_TYPE}' and name='${folderName.replace(/'/g, "\\'")}' and trashed=false`);
    const found = (await (await this.#call(`${API}/files?q=${query}&fields=files(id)&pageSize=1`)).json()).files?.[0];
    const id =
      found?.id ??
      (await (await this.#call(`${API}/files?fields=id`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: folderName, mimeType: FOLDER_TYPE }) })).json()).id;
    this.#save({ folderId: id });
    return id;
  }

  /** Save a JSON-able object as a file in the folder. Returns { id, name }. */
  async upload(name, data) {
    const parent = await this.ensureFolder();
    const boundary = `vk${Math.random().toString(36).slice(2)}`;
    const body =
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name, parents: [parent], mimeType: 'application/json' })}\r\n` +
      `--${boundary}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(data)}\r\n--${boundary}--`;
    const response = await this.#call(`${UPLOAD}/files?uploadType=multipart&fields=id,name`, {
      method: 'POST',
      headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
      body,
    });
    return response.json();
  }

  /** Replace the content of a file this app made. */
  async update(fileId, data) {
    const response = await this.#call(`${UPLOAD}/files/${encodeURIComponent(fileId)}?uploadType=media&fields=id,name`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return response.json();
  }

  /** Files in the folder, newest first: [{ id, name, createdTime, size }]. */
  async list() {
    const parent = await this.ensureFolder();
    const query = encodeURIComponent(`'${parent}' in parents and trashed=false`);
    const response = await this.#call(`${API}/files?q=${query}&orderBy=createdTime desc&pageSize=200&fields=files(id,name,createdTime,size)`);
    return (await response.json()).files ?? [];
  }

  /** The parsed JSON of one file. */
  async read(fileId) {
    const response = await this.#call(`${API}/files/${encodeURIComponent(fileId)}?alt=media`);
    try {
      return await response.json();
    } catch {
      throw new DriveError('That file is not valid JSON.');
    }
  }
}
