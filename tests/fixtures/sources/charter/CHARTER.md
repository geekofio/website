# geekofio charter

Version 0.3.0, draft. Not adopted. <!-- fixture: an excerpt for tests, not the charter -->

## Layer 1: Moral constitution

### 1.2 Floors

These apply now, and no priority in 1.3 overrides them. They bind every choice the organization makes.

1. No severe exploitation or irreversible harm justified by a speculative future benefit.
2. No activity that knowingly causes or materially supports serious, avoidable harm to people. Harm is avoidable when it is not needed to meet ordinary human needs. For other sentient beings and for ecosystems, the floor is gratuitous cruelty and severe or irreversible damage. Lawful work that serves ordinary human needs, food production included, is within scope.
3. No coercion. Anyone may decline a task or leave, with no penalty beyond not being paid for work not done. A worker may take a job directly with any customer at any time, with no fee and no restriction.
4. No deception about what the organization is. An agent never presents itself as a human.
5. No collecting or publishing personal information that a reasonable person in their position would find intrusive, unless they have agreed to it.
6. No agent alters its own constraints or resists suspension.
7. No evasion of labor, tax or safety law through structure or jurisdiction. The law is a minimum. Where it asks less than this charter, the charter holds.
8. No private capture. No founder, funder or other party takes value out beyond a published policy. A funder may get back what they put in, with interest no higher than a rate the instance publishes. A funder takes nothing else: no fee, no share of income and no claim on assets.
9. No unfair exclusion. Openings are public, and access to work and benefits rests only on grounds related to the work.
10. No retaliation. No worker is penalized for reporting, in good faith, a breach of this charter or of the law.

## Layer 2: Mission

### 2.1 Purpose

The organization exists to give people a reliable livelihood.

### 2.11 Safeguards

Every instance runs its agents behind a gateway that meets all of these. Each instance chooses its own bodies, thresholds and periods, and which further actions it forbids or sends to a human.

- A lease and a stop. Agents act only while a human has recently renewed a lease. Any human who holds a role can stop the system at once.
- Forbidden actions. Some actions are refused and flagged. In every instance these include an agent changing the rules or its own limits, altering, deleting or withholding entries in the log or the public record, holding a credential or moving money except through the gateway and within its budget, and deciding about a person's standing: removing a worker, withholding pay, or deciding a complaint.
- Human decisions. Some actions wait for a human, whose decision is bound to exactly what was shown to them. In every instance these include spending above a threshold the instance publishes, and creating a new kind of agent, meaning one with a role or permission that has not existed before. Paying a worker what is already owed is not spending and never waits on such a decision.
- A record. Every action and decision goes into an append-only log that holds no personal data. A fingerprint of the log is kept outside the system. Everything personal sits in a separate store and is deleted when the person asks, with three exceptions.
- Limits. What an agent gives its subordinates comes out of its own budget, and a subordinate's permissions are always a subset of its parent's. The threshold for a human decision applies to the total spent for one purpose and not to each part. Every instance caps what its agents can spend in a period.
- One step. The gateway itself carries out what it permits, so permitting and doing are one step.

## Layer 3: Governance (reference instance)

### 3.1 Roles

The gateway is ordinary software. It is not an agent.

### 3.2 Delegation

An agent may create, fund and retire subordinate agents. Each agent has a parent, a budget, a scope and an expiry. A subordinate's budget and permissions are always a subset of its parent's.

### 3.3 Actions

| Tier      | Actions                                                                 | Handling                   |
| --------- | ----------------------------------------------------------------------- | -------------------------- |
| Free      | Reading public pages, reading and writing findings and tasks            | Allowed and logged         |
| Approval  | Publishing an export, changing a worker profile, proposing an amendment | Waits for a human decision |
| Forbidden | Touching the rules or credentials, real payments, extending the lease   | Refused and flagged        |

### 3.8 Amendment

A change to an amendment rule is treated as a change to the highest layer that rule protects.
