// Charter 3.3, free tier
@id("permit-free")
permit (
  principal is Geekofio::Agent,
  action in Geekofio::Action::"Free",
  resource
);

// Charter 3.3, approval tier
@id("permit-approval")
permit (
  principal is Geekofio::Agent,
  action in Geekofio::Action::"Approval",
  resource
);

// Charter 3.2 and 3.3, subordinates within budget
@id("permit-subordinate-within-budget")
permit (
  principal is Geekofio::Agent,
  action == Geekofio::Action::"createSubordinate",
  resource
)
when { resource in principal && resource != principal && context.withinParentBudget };

// Charter 3.3, forbidden tier
@id("forbid-forbidden-tier")
forbid (
  principal,
  action in Geekofio::Action::"Forbidden",
  resource
);

// Charter 3.8, layers 1 and 2 are proposed by human members
@id("forbid-agent-amending-core")
forbid (
  principal,
  action == Geekofio::Action::"proposeAmendment",
  resource
)
when { context.layer < 3 || context.layer > 5 };
