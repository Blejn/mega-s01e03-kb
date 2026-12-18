// What a merged ticket turns out to hold, problem by problem. Pages explain it; this file is what runs.
import { causeOf, type Cause, type Report, type Tenant } from '#lib/kb/causes';

// Problems are named for what the customer sees, not for the code that causes them.
// `swapped-dates`: day and month change places. causes.ts splits these into `parser` and `hint`, but
// it tells them apart by `channel`, the way the report reached the desk, not the way the booking was
// made. The reports themselves read the same on every channel, so both causes are one problem here.
// `shifted-day` is what some reports themselves say: the date did not swap, it moved by one day
// (desk-notes.json, `oneDayMove`). A day/month swap cannot do that, so they are a problem of their
// own, whatever the tenant. Its cause is not known yet. Counted the desk's way (causes.ts `readAs`):
// a report stays counted where it is filed, and is counted again under the problem it reads as.
export type Problem = 'swapped-dates' | 'shifted-day' | 'unplaced';

const BY_CAUSE: Record<Cause, Problem> = { parser: 'swapped-dates', hint: 'swapped-dates' };

// Where a report is filed: by tenant, as the desk files it.
export function problemOf(r: Report, t: Tenant | undefined): Problem {
  const cause = causeOf(r, t);
  return cause ? BY_CAUSE[cause] : 'unplaced';
}

export type ProblemGroup = {
  problem: Problem;
  reports: Report[];
  tenants: number;
  channels: Record<string, number>;
  firstSeen: string;
  lastSeen: string;
  // Set when these reports are also counted under the problem they are filed in.
  filedUnder?: Problem;
};

// Every report is counted once where it is filed, so those groups add up to the ticket. Reports read as
// a one-day move are counted again, in a `shifted-day` group of their own.
export function groupByProblem(
  reports: Report[],
  tenantOf: (r: Report) => Tenant | undefined,
  oneDayMove: readonly string[],
): ProblemGroup[] {
  const filed = new Map<Problem, Report[]>();
  for (const r of reports) {
    const p = problemOf(r, tenantOf(r));
    filed.set(p, [...(filed.get(p) ?? []), r]);
  }
  const groups = [...filed.entries()].map(([problem, rs]) => group(problem, rs));
  const shifted = reports.filter((r) => oneDayMove.includes(r.id));
  if (shifted.length) {
    const under = new Set(shifted.map((r) => problemOf(r, tenantOf(r))));
    groups.push({ ...group('shifted-day', shifted), filedUnder: under.size === 1 ? [...under][0] : undefined });
  }
  return groups.sort((a, b) => b.reports.length - a.reports.length);
}

function group(problem: Problem, rs: Report[]): ProblemGroup {
  const days = rs.map((r) => r.receivedAt.slice(0, 10)).sort();
  return {
    problem,
    reports: rs,
    tenants: new Set(rs.map((r) => r.tenant)).size,
    channels: rs.reduce<Record<string, number>>((n, r) => ({ ...n, [r.channel]: (n[r.channel] ?? 0) + 1 }), {}),
    firstSeen: days[0],
    lastSeen: days[days.length - 1],
  };
}
