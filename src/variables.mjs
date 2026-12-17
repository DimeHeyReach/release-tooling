// Repository variables (Settings → Secrets and variables → Actions → Variables).
export const LIVE_VARIABLE = 'RELEASE_TOOLING_LIVE_VERSION';

export async function getVariable(github, repository, name) {
  try {
    return (await github.request('GET', `/repos/${repository}/actions/variables/${name}`)).value ?? null;
  } catch (err) {
    if (err.status === 404) return null;
    throw err;
  }
}

export async function setVariable(github, repository, name, value) {
  try {
    await github.request('PATCH', `/repos/${repository}/actions/variables/${name}`, { name, value });
  } catch (err) {
    if (err.status !== 404) throw err;
    await github.request('POST', `/repos/${repository}/actions/variables`, { name, value });
  }
}
