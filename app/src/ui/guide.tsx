import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Popover, Button, Typography } from 'antd';
import { InfoCircleOutlined } from '@ant-design/icons';
import { getGuide, type Guide } from '../engine/bridge';

// One guide list for the whole tool (the same list the classic tool uses): page, section, button and field help.
const Ctx = createContext<Guide | null>(null);
export function GuideProvider({ children }: { children: ReactNode }) {
  const [g, setG] = useState<Guide | null>(null);
  useEffect(() => { getGuide().then(setG).catch(() => setG(null)); }, []);
  return <Ctx.Provider value={g}>{children}</Ctx.Provider>;
}
export const useGuide = () => useContext(Ctx);

// extra help for the new screens (added to the same list; a test checks every section here has text)
export const NEW_HELP: Record<string, [string, string, string]> = {
  'Today': ['The jobs that need you today, most important first.', 'Press the button on a job; it takes you to the exact place or does it.', 'Red jobs change the profit – do them first.'],
  'Board': ['Every account and month as a coloured box: green clean, amber to check, red mistakes, grey locked.', 'Click a box to open that month\'s money lines.', 'Only accounts with files are shown unless you switch on “All accounts”.'],
  'To do': ['One numbered work list of everything to fix or check.', 'Filter by type, account, VA or month; search any word; sort any column.', 'Mistakes (red) change the profit. “Cannot audit” means a file is missing.'],
  'Files missing': ['Files each account still needs for its months.', 'Copy the message and send it to the VA. Files put in Drive are read by themselves.', 'Months without their files cannot be locked.'],
  'Close months': ['Months ready to lock, months that must be fixed first, and months already locked.', 'Press Lock (or Lock all clean). The tool runs the checks first and shows them; only months that pass are locked.', 'A locked month can only change through an adjustment with a reason.'],
  'Money lines': ['Every money line of this account-month with the file, tab and row it came from.', 'Filter by kind, search an order, sort by amount. Totals at the bottom must equal the audit.', 'A red check means the lines do not add up to the audit – tell Claude.'],
  'Rules': ['The limits and days the tool works by: small-amount rule and month-end calendar.', 'Set them once and press Save rules. The lists are worked out again at once.', 'Mistakes never clear by the rule. Every change is kept in the change log.'],
  'Cases': ['Items that needed a decision, with the evidence, the decision, who and when.', 'Open a case from a To do line (+ Case). Add notes; close it with a decision.', 'Notes are never deleted. An open case stops the month from being fully closed.'],
  'Close checklist': ['The 7 steps a month needs before it is closed, ticked by the tool itself.', 'Red steps say what is missing. Fix them in order; the bar shows how far the month is.', 'Bank / Wise statement is needed to prove the money really arrived.'],
  'Bank match': ['Proof that the money is really there: payouts found in the bank / Wise, VA costs found on the card.', 'Open a row to see each payout and the bank line it matched. Red = not found.', 'Without a statement nothing is proven – ask the VA for it.'],
  'Accounts': ['Every account (shop) with its VA, team, type and VAT.', 'Change a value right in the table – it is saved at once and logged. Tick rows and press Set VA to give many shops to one VA.', 'Shops without a VA get no file reminders and no VA score.'],
  'Start audit': ['Starts an audit in three steps: account and month, folder, Start. You see what is read while it works, and the result for every account and month.', 'Pick the account and month (or leave them empty), choose the folder or files in Google Drive, press Start audit.', 'Only files Google lets your account open can be read. The tool never changes your files.'],
  'Google Drive': ['The list of your audit folders. Only these are shown and read; every other folder of your Google Drive is hidden and never opened by the tool.', 'Press “Add a folder” to look in all of Google Drive and tick the ones with audit files. Three dots next to a folder: “Never read”.', 'Taking a folder off the list changes nothing in Google Drive, and you can undo it.'],
  'Import': ['Brings in any file: Excel, CSV, Google Sheets, PDF, Word, pictures, zip, e-mails. Every tab and row is read.', 'Drop files or a folder, or paste Drive links. Then look at the list: change account or month, switch Use off, press OK on guesses.', 'A new layout is kept aside, never lost: map its columns once and the tool remembers it.'],
  'All accounts': ['Every account as one tile: audited or not, sales, profit or loss, and who gets what.', 'Choose the dates, press a colour or use the filters, then press a tile to open its full accounts. On / off chooses what the tiles show.', 'Whole months are the audit’s own numbers. Other dates count each line on its own day and are provisional.'],
  'Month run': ['Runs the month for every account, one after the other: files, read, worked out, checked, kept.', 'Press Start now, or leave “By itself” on. Open an account to see why it is not final yet. Copy the ready message for a VA.', 'Final needs every proof. What cannot be proven, for example without a bank statement, you can accept with a reason; a mistake never. One account with an error never stops the others.'],
  'Full accounts': ['All accounts of one shop in seven short pages: result, money in and out, shares, by dates, proofs, every line, files.', 'Go through with Next and tick each page when you checked it. Excel / PDF makes a file of the same figures.', 'A tick remembers the profit of that moment. If the profit changes later, the tick turns amber.'],
  'Group report': ['All companies and accounts of one month on one page, with company and group totals.', 'Pick the month. Click an account line to see its money lines. Read the checks across all accounts at the bottom.', 'Accounts without an audit for that month are not in the totals.'],
  'Trends': ['Profit month by month for all accounts and the ones you pick.', 'Pick up to 5 accounts to compare. An arrow ↓ marks a month where profit fell by more than 30%.', 'A month without an audit shows –; it is not a zero.'],
  'Held money': ['Money eBay kept back when the report was downloaded, per account and month, with the orders behind it.', 'Download that month’s report again after delivery; held money then shows as paid.', 'Money held for long, or a high held %, is a sign of account trouble: see Account health.'],
  'Account health': ['Warning signs per account and month: held money, refund rate, ads share of sales, INAD and Below Standard fees.', 'Start with “Act now”; click a row to open its money lines.', 'Red twice in a row means talk to the VA the same day.'],
  Stock: ['Own stock: stock in minus what eBay sold, with value left and cost of sold (FIFO).', 'Add goods with “Stock in” when they arrive; fix negative stock first.', 'Negative stock means a stock-in entry is missing or a SKU differs.'],
  History: ['Older locked months, kept aside so the main screens stay fast.', 'Open to look at one month; Move back to bring it into the main screens.', 'Nothing is lost: files and numbers stay as they were locked.'],
  Lists: ['The lists behind every dropdown and filter (teams, VAs, companies, platforms…) and your own fields.', 'Add, rename (changes everywhere) or remove (only when no account uses it).', 'Custom dropdown fields show in the filters at once.'],
  'VA scores': ['One score out of 100 per VA, from mistakes, late files, things to check and open cases.', 'Start with the lowest score; “Work on first” says what pulls it down.', 'Shops without a VA are scored together under (no VA) – give them a VA in Accounts.'],
  'Fix it for me': ['Orders without a cost, each with the most likely answer and how sure the tool is.', 'Press Use it (or Use all 90%+ sure). The audit is worked out again at once. Undo or Take back any time.', 'A red suggested cost is higher than the sale – look before you use it.'],
  'Settings': ['Every connection and safety item at a glance: green works, red needs you.', 'Press Open or Sign in on a red line – it takes you to the exact place.', 'Google sign-in is needed for Drive files and the server copy.'],
  'From profit to money in the bank': ['Why the profit is not the same as the money paid to the bank this month.', 'Read top to bottom: profit, plus cost of goods (paid on the card), equals eBay money; then money moved between months and held, equals payouts.', '“Not explained” should be £0.00 – if not, a file of the month is missing.'],
  'Partners': ['Each person’s share per account and month, from the split set on each account.', 'Pick the person, press Copy statement and send it; when they reply, press Mark agreed (how they agreed is kept).', 'Shares of open months can still change – lock the month before you send.'],
  'Proof checks': ['The ledger lines added up and compared with the audit numbers.', 'All green = every pound is explained by a file row.', 'Red = a difference to look at.'],
};

export function HelpDot({ k, size = 15 }: { k: string; size?: number }) {
  const g = useGuide();
  const h = NEW_HELP[k] || (g && g.sections[k]) || null;
  if (!h) return null;
  const body = (
    <div style={{ maxWidth: 340 }}>
      <Typography.Text strong>What it is</Typography.Text><p style={{ margin: '2px 0 8px' }}>{h[0]}</p>
      {h[1] && <><Typography.Text strong>How to use it</Typography.Text><p style={{ margin: '2px 0 8px' }}>{h[1]}</p></>}
      {h[2] && <><Typography.Text strong type="warning">Watch out</Typography.Text><p style={{ margin: '2px 0 0' }}>{h[2]}</p></>}
    </div>
  );
  return (
    <Popover content={body} title={k} trigger={['hover', 'click']} placement="bottomLeft">
      <Button type="text" size="small" aria-label={'What is ' + k + '?'} icon={<InfoCircleOutlined style={{ fontSize: size, color: '#7a8796' }} />} style={{ marginLeft: 4, width: 26, height: 26 }} />
    </Popover>
  );
}

// "If you do it / if you don't" for a button (shown on hover and in the tour)
export function doHint(does: string, yes?: string, no?: string) {
  return [does, yes ? 'If you do it: ' + yes : '', no ? 'If you don\'t: ' + no : ''].filter(Boolean).join('\n');
}
