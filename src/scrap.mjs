// "Scrap release": the release won't ship, or it shipped, went wrong, was rolled
// back in Microtica, and we won't hotfix it. The number is burned forever.
// Refused for the release that is live in production right now (roll back in
// Microtica first: GitHub learns about the rollback from its deploy event) and
// for a release already merged into master.
import { parseVersion, formatVersion, releaseBranchName, scrappedTagName } from './versions.mjs';
import { findReleasePr } from './release-pr.mjs';
import { DEPLOYED_LABEL } from './deployed.mjs';
import { LIVE_VARIABLE, getVariable } from './variables.mjs';

export async function scrapRelease({ git, github, repository, version: raw, mainBranch = 'master', actor = 'someone' }) {
  const version = parseVersion(raw?.startsWith('v') ? raw : `v${raw ?? ''}`);
  if (!version) throw new Error(`"${raw}" is not a version like v2.16.0.`);
  const branch = releaseBranchName(version);
  if (!git.remoteBranches().includes(branch)) throw new Error(`${branch} does not exist.`);

  const sha = git.sha(`origin/${branch}`);
  if (git.isReleaseMerged(`origin/${mainBranch}`, sha)) {
    throw new Error(`${branch} is already merged into ${mainBranch}; its code is there for good, so it can't be scrapped.`);
  }

  const tag = formatVersion(version);
  const pr = await findReleasePr(github, { repository, branch, mainBranch });
  // What's live: the variable the deployed handler records; before its first
  // deploy event, fall back to the deployed label on the release PR.
  const live = await getVariable(github, repository, LIVE_VARIABLE);
  const isLive = live
    ? live === tag
    : Boolean(pr) && (await github.request('GET', `/repos/${repository}/issues/${pr.number}/labels`)).some((l) => l.name === DEPLOYED_LABEL);
  if (isLive) {
    throw new Error(`${tag} is live in production right now, so it can't be scrapped. Roll back in Microtica first; once Microtica reports the rollback, ${tag} is no longer live and can be scrapped.`);
  }
  const wasDeployed = git.tags().includes(tag);

  // Burn the number first: if anything later fails, the number is still safe.
  git.pushNewTag(sha, scrappedTagName(version));

  if (pr) {
    await github.request('POST', `/repos/${repository}/issues/${pr.number}/comments`, {
      body: `🗑️ ${tag} was scrapped by @${actor}. The number won't be used again.`,
    });
    await github.request('PATCH', `/repos/${repository}/pulls/${pr.number}`, { state: 'closed' });
  }

  // PRs aimed at the release (RCs, hotfixes) are closed by GitHub when the branch goes; list them first.
  const incoming = (await github.request('GET', `/repos/${repository}/pulls?state=open&base=${encodeURIComponent(branch)}`))
    .map((p) => ({ number: p.number, head: p.head.ref }));

  git.deleteBranch(branch, sha);
  return { version: tag, branch, sha, pr: pr?.number ?? null, wasDeployed, incoming };
}

export function summarizeScrap(r) {
  const lines = [`## 🗑️ Scrapped ${r.version}`, '', `- Marker \`scrapped/${r.version}\` created at \`${r.sha.slice(0, 7)}\`.`, `- Branch \`${r.branch}\` deleted.`];
  if (r.pr) lines.push(`- Release PR #${r.pr} closed.`);
  if (r.wasDeployed) lines.push(`- It had been in production before; its tag \`${r.version}\` stays as a record.`);
  if (r.incoming.length) {
    lines.push('', 'These PRs were aimed at it and have been closed by GitHub. Point them at another release if they should still ship:');
    lines.push(...r.incoming.map((p) => `- #${p.number} \`${p.head}\``));
  }
  return lines.join('\n');
}
