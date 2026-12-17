// Branches Manage repo uses for the workflow files.
//  - INSTALL_BRANCH: the first install (and updates in warn/off mode), as a PR to master.
//  - UPDATE_RC: updates in enforce mode. There is no exception into master: an
//    update rides the next release like any RC, and reaches master when it ships.
export const INSTALL_BRANCH = 'release-tooling/install';
export const UPDATE_RC = 'rc/release-tooling-update';
