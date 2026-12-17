// "Create release": work out the version, check for unmerged releases and
// create release/vX.Y.Z on origin, always cut from master (master holds only
// released code). A patch is one patch above the version in production.
import {
  usedVersions, nextVersion, formatVersion, compareVersions,
  parseReleaseBranch, releaseBranchName, latestShipped,
} from './versions.mjs';

/** Open release branches whose tip is not in the main branch yet. */
export function findUnmergedReleases(git, mainBranch) {
  return git
    .remoteBranches()
    .map((b) => ({ branch: b, version: parseReleaseBranch(b) }))
    .filter((r) => r.version && !git.isReleaseMerged(`origin/${mainBranch}`, `origin/${r.branch}`))
    .sort((a, b) => compareVersions(a.version, b.version))
    .map((r) => r.branch);
}

/** Works out everything without changing anything. */
export function planCreateRelease(git, { bump, mainBranch = 'master' }) {
  const tags = git.tags();
  const used = usedVersions({ branches: git.remoteBranches(), tags });
  const shipped = bump === 'patch' ? latestShipped(tags) : null;
  const version = nextVersion(bump, used, shipped);
  const baseRef = `origin/${mainBranch}`;
  return {
    version: formatVersion(version),
    branch: releaseBranchName(version),
    patchOf: shipped ? formatVersion(shipped) : null,
    baseRef,
    baseSha: git.sha(baseRef),
    unmerged: findUnmergedReleases(git, mainBranch),
  };
}

/**
 * Runs the plan. Returns { created: false, plan } when unmerged releases
 * exist and the caller didn't choose to proceed anyway.
 */
export function createRelease(git, options) {
  const plan = planCreateRelease(git, options);
  if (plan.unmerged.length && !options.proceedWithUnmerged) return { created: false, plan };
  git.pushNewBranch(plan.baseSha, plan.branch);
  return { created: true, plan };
}

/** Markdown for the workflow run summary. */
export function summarize({ created, plan }) {
  const lines = [];
  if (created) {
    lines.push(`## ✅ Created \`${plan.branch}\``, '', `Cut from \`${plan.baseRef}\` at \`${plan.baseSha.slice(0, 7)}\`.`);
    if (plan.patchOf) lines.push('', `A patch for ${plan.patchOf}, the version in production.`);
  } else {
    lines.push(`## ⛔ Not created: \`${plan.branch}\``, '', 'These releases are not merged into master yet:');
  }
  if (plan.unmerged.length) {
    if (created) lines.push('', '⚠️ Created anyway, although these releases are not merged into master yet:');
    lines.push('', ...plan.unmerged.map((b) => `- \`${b}\``));
  }
  if (!created) lines.push('', 'To create it anyway, run the workflow again with **Proceed with unmerged releases** ticked.');
  return lines.join('\n');
}
