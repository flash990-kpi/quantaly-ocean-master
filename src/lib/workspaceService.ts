/**
 * Quantaly Google Workspace Service Integration
 * Direct client-side REST API helpers authenticated via in-memory Google OAuth access token.
 */

import { getCachedAccessToken } from './firebase';

export class WorkspaceAuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.name = 'WorkspaceAuthError';
    this.status = status;
  }
}

export interface WorkspaceApiOptions {
  accessToken?: string;
}

export interface CreateCalendarEventPayload {
  summary: string;
  description?: string;
  start: { dateTime: string };
  end: { dateTime: string };
  conferenceData?: {
    createRequest: {
      requestId: string;
      conferenceSolutionKey: { type: 'hangoutsMeet' };
    };
  };
}

export interface MeetSpaceResponse {
  name: string;
  meetingUri: string;
  meetingCode: string;
  config?: {
    accessType?: string;
    entryPointAccess?: string;
  };
}

const getAuthHeader = (options?: WorkspaceApiOptions) => {
  const token = options?.accessToken || getCachedAccessToken();
  if (!token) {
    throw new WorkspaceAuthError(
      'Sessione Google Workspace non attiva. Clicca su "Connetti Google Workspace" per sincronizzare i tuoi dati reali.',
      401
    );
  }
  return {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };
};

async function handleGoogleResponse<T>(res: Response, apiName: string): Promise<T> {
  if (res.status === 401) {
    throw new WorkspaceAuthError(
      `Token Google scaduto per ${apiName}. Riconnetti Google Workspace.`,
      401
    );
  }
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const errJson = await res.json();
      detail = errJson?.error?.message || detail;
    } catch {
      // ignore parse error
    }
    throw new Error(`${apiName} (${res.status}): ${detail}`);
  }
  if (res.status === 204) {
    return {} as T;
  }
  return res.json() as Promise<T>;
}

// 1. Google Drive API
export const driveService = {
  async listFiles(query = '', pageSize = 20, options?: WorkspaceApiOptions) {
    const headers = getAuthHeader(options);
    const q = query ? `&q=${encodeURIComponent(query)}` : '';
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files?pageSize=${pageSize}${q}&orderBy=modifiedTime%20desc&fields=files(id,name,mimeType,webViewLink,iconLink,createdTime,modifiedTime)`,
      { headers }
    );
    return handleGoogleResponse<{
      files?: Array<{
        id: string;
        name: string;
        mimeType: string;
        webViewLink?: string;
        modifiedTime?: string;
      }>;
    }>(res, 'Google Drive');
  },

  async getFileMetadata(fileId: string, options?: WorkspaceApiOptions) {
    const headers = getAuthHeader(options);
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=id,name,mimeType,webViewLink,size,createdTime`,
      { headers }
    );
    return handleGoogleResponse<Record<string, unknown>>(res, 'Google Drive');
  },
};

// 2. Gmail API
export const gmailService = {
  async listMessages(maxResults = 10, options?: WorkspaceApiOptions) {
    const headers = getAuthHeader(options);
    const res = await fetch(
      `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=${maxResults}`,
      { headers }
    );
    return handleGoogleResponse<{ messages?: Array<{ id: string }> }>(res, 'Gmail');
  },

  async sendEmail(to: string, subject: string, bodyText: string, options?: WorkspaceApiOptions) {
    const headers = getAuthHeader(options);
    const emailLines = [
      `To: ${to}`,
      'Content-Type: text/plain; charset=utf-8',
      'MIME-Version: 1.0',
      `Subject: ${subject}`,
      '',
      bodyText,
    ];
    const utf8Bytes = new TextEncoder().encode(emailLines.join('\r\n'));
    let binary = '';
    utf8Bytes.forEach((b) => {
      binary += String.fromCharCode(b);
    });
    const rawEmail = btoa(binary)
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');

    const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
      method: 'POST',
      headers,
      body: JSON.stringify({ raw: rawEmail }),
    });
    return handleGoogleResponse<{ id: string }>(res, 'Gmail');
  },
};

// 3. Google Calendar API
export const calendarService = {
  async listEvents(
    timeMin = new Date().toISOString(),
    maxResults = 20,
    options?: WorkspaceApiOptions
  ) {
    const headers = getAuthHeader(options);
    const res = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${encodeURIComponent(timeMin)}&maxResults=${maxResults}&orderBy=startTime&singleEvents=true`,
      { headers }
    );
    return handleGoogleResponse<{
      items?: Array<{
        id: string;
        summary: string;
        description?: string;
        start?: { dateTime?: string; date?: string };
        end?: { dateTime?: string; date?: string };
        hangoutLink?: string;
        htmlLink?: string;
        conferenceData?: { entryPoints?: Array<{ uri?: string }> };
      }>;
    }>(res, 'Google Calendar');
  },

  async createEvent(event: CreateCalendarEventPayload, options?: WorkspaceApiOptions) {
    const headers = getAuthHeader(options);
    const querySuffix = event.conferenceData ? '?conferenceDataVersion=1' : '';
    const res = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/primary/events${querySuffix}`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify(event),
      }
    );
    return handleGoogleResponse<{
      id: string;
      summary: string;
      start?: { dateTime?: string; date?: string };
      end?: { dateTime?: string; date?: string };
      hangoutLink?: string;
      htmlLink?: string;
      conferenceData?: { entryPoints?: Array<{ uri?: string }> };
    }>(res, 'Google Calendar');
  },

  async deleteEvent(eventId: string, options?: WorkspaceApiOptions) {
    const headers = getAuthHeader(options);
    const res = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}`,
      { method: 'DELETE', headers }
    );
    return handleGoogleResponse<Record<string, never>>(res, 'Google Calendar');
  },

  async createMeetSession(summary: string, options?: WorkspaceApiOptions) {
    const start = new Date();
    const end = new Date(start.getTime() + 60 * 60 * 1000);
    return this.createEvent(
      {
        summary,
        start: { dateTime: start.toISOString() },
        end: { dateTime: end.toISOString() },
        conferenceData: {
          createRequest: {
            requestId: `quantaly-meet-${Date.now()}`,
            conferenceSolutionKey: { type: 'hangoutsMeet' },
          },
        },
      },
      options
    );
  },
};

// 4. Google Docs API
export const docsService = {
  async getDocument(documentId: string, options?: WorkspaceApiOptions) {
    const headers = getAuthHeader(options);
    const res = await fetch(
      `https://docs.googleapis.com/v1/documents/${encodeURIComponent(documentId)}`,
      { headers }
    );
    return handleGoogleResponse<{
      documentId: string;
      title: string;
      body?: {
        content?: Array<{
          paragraph?: { elements?: Array<{ textRun?: { content?: string } }> };
        }>;
      };
    }>(res, 'Google Docs');
  },

  async createDocument(title: string, initialText?: string, options?: WorkspaceApiOptions) {
    const headers = getAuthHeader(options);
    const res = await fetch('https://docs.googleapis.com/v1/documents', {
      method: 'POST',
      headers,
      body: JSON.stringify({ title }),
    });
    const created = await handleGoogleResponse<{ documentId: string; title: string }>(
      res,
      'Google Docs'
    );

    if (initialText && created.documentId) {
      await fetch(
        `https://docs.googleapis.com/v1/documents/${encodeURIComponent(created.documentId)}:batchUpdate`,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({
            requests: [
              {
                insertText: {
                  location: { index: 1 },
                  text: initialText,
                },
              },
            ],
          }),
        }
      ).catch(() => null);
    }

    return created;
  },
};

// 5. Google Tasks API
export const tasksService = {
  async listTaskLists(options?: WorkspaceApiOptions) {
    const headers = getAuthHeader(options);
    const res = await fetch('https://tasks.googleapis.com/tasks/v1/users/@me/lists', {
      headers,
    });
    return handleGoogleResponse<{ items?: Array<{ id: string; title: string }> }>(
      res,
      'Google Tasks'
    );
  },

  async listTasks(tasklistId = '@default', options?: WorkspaceApiOptions) {
    const headers = getAuthHeader(options);
    const res = await fetch(
      `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(tasklistId)}/tasks?showCompleted=true&showHidden=false&maxResults=30`,
      { headers }
    );
    return handleGoogleResponse<{
      items?: Array<{
        id: string;
        title: string;
        notes?: string;
        status?: string;
        due?: string;
      }>;
    }>(res, 'Google Tasks');
  },

  async createTask(
    title: string,
    notes?: string,
    tasklistId = '@default',
    options?: WorkspaceApiOptions
  ) {
    const headers = getAuthHeader(options);
    const res = await fetch(
      `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(tasklistId)}/tasks`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({ title, notes }),
      }
    );
    return handleGoogleResponse<{
      id: string;
      title: string;
      notes?: string;
      status?: string;
    }>(res, 'Google Tasks');
  },

  async updateTaskStatus(
    taskId: string,
    status: 'needsAction' | 'completed',
    tasklistId = '@default',
    options?: WorkspaceApiOptions
  ) {
    const headers = getAuthHeader(options);
    const res = await fetch(
      `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(tasklistId)}/tasks/${encodeURIComponent(taskId)}`,
      {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ status }),
      }
    );
    return handleGoogleResponse<{ id: string; status: string }>(res, 'Google Tasks');
  },

  async deleteTask(taskId: string, tasklistId = '@default', options?: WorkspaceApiOptions) {
    const headers = getAuthHeader(options);
    const res = await fetch(
      `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(tasklistId)}/tasks/${encodeURIComponent(taskId)}`,
      { method: 'DELETE', headers }
    );
    return handleGoogleResponse<Record<string, never>>(res, 'Google Tasks');
  },
};

// 6. Google Forms API
export const formsService = {
  async getForm(formId: string, options?: WorkspaceApiOptions) {
    const headers = getAuthHeader(options);
    const res = await fetch(
      `https://forms.googleapis.com/v1/forms/${encodeURIComponent(formId)}`,
      { headers }
    );
    return handleGoogleResponse<{
      formId: string;
      info?: { title?: string; description?: string };
      items?: Array<{
        title?: string;
        questionItem?: {
          question?: {
            choiceQuestion?: { options?: Array<{ value: string }> };
          };
        };
      }>;
    }>(res, 'Google Forms');
  },

  async createForm(title: string, options?: WorkspaceApiOptions) {
    const headers = getAuthHeader(options);
    const res = await fetch('https://forms.googleapis.com/v1/forms', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        info: {
          title,
          documentTitle: title,
        },
      }),
    });
    return handleGoogleResponse<{
      formId: string;
      responderUri?: string;
      info?: { title?: string };
    }>(res, 'Google Forms');
  },
};

// 7. Google Meet REST API v2
export const meetService = {
  async createSpace(options?: WorkspaceApiOptions): Promise<MeetSpaceResponse> {
    const headers = getAuthHeader(options);
    const res = await fetch('https://meet.googleapis.com/v2/spaces', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        config: {
          accessType: 'OPEN',
        },
      }),
    });
    return handleGoogleResponse<MeetSpaceResponse>(res, 'Google Meet');
  },

  async getSpace(spaceNameOrCode: string, options?: WorkspaceApiOptions): Promise<MeetSpaceResponse> {
    const headers = getAuthHeader(options);
    const path = spaceNameOrCode.startsWith('spaces/')
      ? spaceNameOrCode
      : `spaces/${encodeURIComponent(spaceNameOrCode)}`;
    const res = await fetch(`https://meet.googleapis.com/v2/${path}`, { headers });
    return handleGoogleResponse<MeetSpaceResponse>(res, 'Google Meet');
  },
};

// 8. Google Contacts / People API
export const contactsService = {
  async listContacts(pageSize = 30, options?: WorkspaceApiOptions) {
    const headers = getAuthHeader(options);
    const res = await fetch(
      `https://people.googleapis.com/v1/people/me/connections?pageSize=${pageSize}&personFields=names,emailAddresses,photos,phoneNumbers`,
      { headers }
    );
    return handleGoogleResponse<{
      connections?: Array<{
        resourceName: string;
        names?: Array<{ displayName?: string }>;
        emailAddresses?: Array<{ value?: string }>;
        photos?: Array<{ url?: string }>;
      }>;
    }>(res, 'Google Contacts');
  },
};

// 9. Google Classroom API
export const classroomService = {
  async listCourses(pageSize = 20, options?: WorkspaceApiOptions) {
    const headers = getAuthHeader(options);
    const res = await fetch(
      `https://classroom.googleapis.com/v1/courses?courseStates=ACTIVE&pageSize=${pageSize}`,
      { headers }
    );
    return handleGoogleResponse<{
      courses?: Array<{
        id: string;
        name: string;
        section?: string;
        room?: string;
        alternateLink?: string;
        enrollmentCode?: string;
      }>;
    }>(res, 'Google Classroom');
  },

  async createCourse(
    payload: { name: string; section?: string; room?: string },
    options?: WorkspaceApiOptions
  ) {
    const headers = getAuthHeader(options);
    const res = await fetch('https://classroom.googleapis.com/v1/courses', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        name: payload.name,
        section: payload.section,
        room: payload.room,
        ownerId: 'me',
        courseState: 'ACTIVE',
      }),
    });
    return handleGoogleResponse<{
      id: string;
      name: string;
      section?: string;
      enrollmentCode?: string;
      alternateLink?: string;
    }>(res, 'Google Classroom');
  },

  async listCourseWork(courseId: string, options?: WorkspaceApiOptions) {
    const headers = getAuthHeader(options);
    const res = await fetch(
      `https://classroom.googleapis.com/v1/courses/${encodeURIComponent(courseId)}/courseWork?pageSize=10`,
      { headers }
    );
    return handleGoogleResponse<{
      courseWork?: Array<{
        id: string;
        courseId: string;
        title: string;
        description?: string;
        alternateLink?: string;
        maxPoints?: number;
        dueDate?: { year: number; month: number; day: number };
      }>;
    }>(res, 'Google Classroom');
  },
};
