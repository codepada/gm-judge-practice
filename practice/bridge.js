const host = window.parent;
if (host === window || !host.practiceRuntime) throw new Error('PRACTICE_HOST_REQUIRED');
export const practiceStorage = host.practiceRuntime.storage;
export const practiceRequest = (path, options) => host.practiceRuntime.request(path, options);
