export const sphereWorkspaceUrl = '/?workspace&lesson=sphere'
const params = new URLSearchParams(location.search)
export const isSphereWorkspace = params.has('workspace') && params.get('lesson') === 'sphere'
export const isEmbeddedLesson = isSphereWorkspace && params.has('embed')
