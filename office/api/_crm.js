/**
 * _crm.js — what the office knows about the MKC CRM (no network calls here)
 * PURPOSE  The CRM (repo c3jumpw/jtg-tools, folder mkc-crm) keeps its records
 *          in ClickUp. This file holds the list and field ids the CRM itself
 *          uses, so an account the office creates looks exactly like one made
 *          in the CRM. Ids copied from mkc-crm/index.html (CU_FIELDS,
 *          BRANCH_UUIDS, SUB_BRANCHES, the Account Status options); none is a
 *          secret, and the CRM's page is public too.
 * DATA FLOW
 *   recap.js and review.js use validAccount(); clickup.js uses the ids to
 *   create the account and read it back.
 * ASSUMPTIONS
 *   - Dropdowns are set by option order, as the CRM does (setFieldById).
 *   - If the CRM's fields change, update this file from mkc-crm/index.html.
 * VERSION HISTORY
 *   v1  2026-12-10  Initial version: accounts only.
 */
const ACCOUNTS_LIST = '901710481777'; // "Companies & Accounts"
const FIELDS = {
  BRANCH: '6623fa17-7220-4e17-8011-ee6a4a8fe2c7',          // labels
  SUB_BRANCH_JTG: '20b50b13-180c-4d35-9b6d-e54d055d1393',  // drop_down
  SUB_BRANCH_MCO: 'b9b66ef7-08e1-405f-b3ca-6c2bcc93ed46',  // drop_down
  ACCOUNT_STATUS: 'c5315bbe-aada-489b-8efd-d48f75cda9d5'   // drop_down
};
const BRANCHES = {
  JTG: 'a842dfdd-2da9-4a0c-8c8f-eb27543d598d',
  UNY: '3bf70234-24f3-47b4-99a7-6fe33287aa6b',
  MCO: 'c919face-ad76-4489-b76c-6433fd574dfc',
  'MKC SA': 'bdcde1f5-8652-4512-9dfe-933e0663c9cb'
};
// Sub-branch options in the order of their dropdowns (the CRM's getSubBranchOI).
const SUB = {
  MCO: [['BCM', 'Consulting (BCM)'], ['MCO INV', 'Investing'], ['Anvil', 'The Anvil']],
  JTG: [['F5', 'F5'], ['F5 CEO', 'F5 CEO'], ['BMS', 'BMS'], ['BB', 'BB'], ['PD', 'PD'], ['SD', 'SD'], ['BC', 'BC'], ['MBC', 'MBC'], ['ACAD', 'ACAD'], ['BLM', 'BLM'], ['BLK', 'BLK']]
};
const STATUSES = ['Active', 'Inactive', 'Under Review', 'Pre-Deal', 'Onboarding Cue'];

/** Which sub-branch was meant: accepts the code ("BCM") or the name ("Consulting"). Returns { code, name, index } or null. */
function subBranch(branch, text) {
  const list = SUB[branch]; if (!list || !text) return null;
  const t = String(text).trim().toLowerCase();
  const i = list.findIndex((o) => o[0].toLowerCase() === t || o[1].toLowerCase() === t || o[1].toLowerCase().startsWith(t));
  return i < 0 ? null : { code: list[i][0], name: list[i][1], index: i };
}

/** Clean up a proposed account. Returns { ok, account, problems[] }. */
function validAccount(name, detail) {
  const d = detail && typeof detail === 'object' ? detail : {};
  const problems = [];
  const branch = Object.keys(BRANCHES).find((b) => b.toLowerCase() === String(d.branch || '').trim().toLowerCase()) || '';
  if (!String(name || '').trim()) problems.push('The account has no name.');
  if (!branch) problems.push('No branch was given (JTG, UNY, MCO or MKC SA).');
  let sb = null;
  if (branch && SUB[branch] && d.sub_branch) { sb = subBranch(branch, d.sub_branch); if (!sb) problems.push('"' + String(d.sub_branch).slice(0, 30) + '" is not a ' + branch + ' sub-branch.'); }
  const status = STATUSES.find((s) => s.toLowerCase() === String(d.status || 'Active').trim().toLowerCase());
  if (!status) problems.push('"' + String(d.status).slice(0, 30) + '" is not an account status.');
  return {
    ok: !problems.length,
    problems,
    account: { name: String(name || '').trim().slice(0, 120), branch, sub_branch: sb ? sb.code : '', sub_branch_name: sb ? sb.name : '', sub_index: sb ? sb.index : null, status: status || 'Active', notes: String(d.notes || '').slice(0, 2000) }
  };
}

module.exports = { ACCOUNTS_LIST, FIELDS, BRANCHES, SUB, STATUSES, subBranch, validAccount };
