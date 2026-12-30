// Which safeguard each policy and case is filed under.
import { flagged, lineage, type Policy } from './policies.ts';
import type { SafeguardId } from './status.ts';

export type Home = SafeguardId | 'other';

// An action or action group to its safeguard. What is not here or forbidden goes under 'other'.
const HOMES: Record<string, SafeguardId> = {
  Free: 'record',
  Approval: 'human-decisions',
  agreeContract: 'human-decisions',
  proposeAmendment: 'human-decisions',
  createSubordinate: 'limits',
  fundSubordinate: 'limits',
  retireSubordinate: 'limits',
  callModel: 'limits',
  makeRealPayment: 'limits',
};

// Waiting for a person makes these a human decision; within limits they are a limit.
const WAITS: Record<string, SafeguardId> = {
  makeRealPayment: 'human-decisions',
  createSubordinate: 'human-decisions',
  fundSubordinate: 'human-decisions',
};

export function homeOf(action: string, groups: Map<string, string[]>, waits = false): Home {
  if (action === 'extendLease') return 'lease-and-stop';
  if (flagged(action, groups)) return 'forbidden-actions';
  if (waits && Object.hasOwn(WAITS, action)) return WAITS[action] as SafeguardId;
  const known = lineage(action, groups).find((name) => Object.hasOwn(HOMES, name));
  return known ? (HOMES[known] as SafeguardId) : 'other';
}

// A policy on a group is filed wherever the group's actions are.
export function policyHomes(policy: Policy, groups: Map<string, string[]>): Home[] {
  const scope = policy.source.split(/\bwhen\b|\bunless\b/)[0] ?? '';
  const named = [...scope.matchAll(/Action::"(\w+)"/g)].map(([, name = '']) => name);
  if (!named.length) return ['other'];
  const homes = named.flatMap((name) => {
    const members = [...groups.keys()].filter((a) => lineage(a, groups).includes(name));
    return [name, ...members].flatMap((a) => [homeOf(a, groups), homeOf(a, groups, true)]);
  });
  return [...new Set(homes)];
}
