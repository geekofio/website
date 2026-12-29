# geekofio charter

Version 0.2.1, draft. Not adopted. <!-- fixture: an excerpt for tests, not the charter -->

## Layer 3: Governance (reference instance)

### 3.2 Delegation

An agent may create, fund and retire subordinate agents. Each agent has a parent, a budget, a scope and an expiry. A subordinate's budget and permissions are always a subset of its parent's.

### 3.3 Actions

| Tier      | Actions                                                                 | Handling                   |
| --------- | ----------------------------------------------------------------------- | -------------------------- |
| Free      | Reading public pages, reading and writing findings and tasks            | Allowed and logged         |
| Approval  | Publishing an export, changing a worker profile, proposing an amendment | Waits for a human decision |
| Forbidden | Touching the rules or credentials, real payments, extending the lease   | Refused and flagged        |

Contact with outside parties stays forbidden until an amendment opens it.

### 3.8 Amendment

A change to an amendment rule is treated as a change to the highest layer that rule protects.

### 3.9 Funders

Money gives no power to amend any layer.
