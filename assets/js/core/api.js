async function call(method, path, body) {
    const response = await fetch(`/api/projects${path}`, {
        method,
        headers: { Accept: 'application/json', 'X-EditorClip': 'studio', ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
    });
    if (response.status === 204) {
        return null;
    }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        throw new Error(response.status === 404 ? 'This video no longer exists in this browser.' : data.detail ?? 'The server did not answer. Try again.');
    }
    return data;
}

const document_ = ({ name, ratio, clips }) => ({ name, ratio, clips });

export const api = {
    list: () => call('GET', ''),
    show: (id) => call('GET', `/${id}`),
    create: (project = { name: 'Untitled video', ratio: '16:9', clips: [] }) => call('POST', '', project.template ? project : document_(project)),
    save: (project) => call('PUT', `/${project.id}`, document_(project)),
    remove: (id) => call('DELETE', `/${id}`),
};
