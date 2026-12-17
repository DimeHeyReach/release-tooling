// "Release merge gate": a release PR into master may only merge while the
// release is the one live in production (it has the deployed label).
//
// Published as a commit status, not a check, so "not deployed yet" can show as
// a yellow pending (which still blocks merging) instead of a red failure that
// makes every release branch look broken until it ships.
import { parseReleaseBranch } from './versions.mjs';
import { DEPLOYED_LABEL } from './deployed.mjs';
import { isToolingUpdate } from './tooling-update.mjs';

export const MERGE_GATE_CONTEXT = 'Release merge gate';

/** state: 'success' | 'pending' | 'failure', or null when the PR doesn't target the main branch. */
export function evaluateMergeGate({ base, head, labels, mainBranch = 'master', author, botLogin }) {
  if (base !== mainBranch) return { state: null, ok: true, message: `Not a PR into ${mainBranch}; nothing to check.` };
  if (isToolingUpdate({ head, author, botLogin })) {
    return { state: 'success', ok: true, message: `Workflow update opened by ${botLogin}; not a release, so no deploy needed.` };
  }
  if (!parseReleaseBranch(head)) {
    return { state: 'failure', ok: false, message: `Only release branches may merge into ${mainBranch}.` };
  }
  return labels.includes(DEPLOYED_LABEL)
    ? { state: 'success', ok: true, message: `${head} is live in production and may merge once approved.` }
    : { state: 'pending', ok: false, message: `Waiting for production deploy: ${head} can merge once it is live.` };
}

/** Publishes the gate on the PR's head commit. */
export async function publishMergeGate(github, { repository, sha, result }) {
  if (!result.state) return false;
  await github.request('POST', `/repos/${repository}/statuses/${sha}`, {
    state: result.state,
    context: MERGE_GATE_CONTEXT,
    description: result.message.length > 140 ? `${result.message.slice(0, 137)}...` : result.message,
  });
  return true;
}
