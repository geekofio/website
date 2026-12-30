// Charter 3.3, free tier
@id("permit-free")
permit (
  principal is Geekofio::Agent,
  action in Geekofio::Action::"Free",
  resource
);

// Charter 3.2 and 3.3, subordinates within both budgets
@id("permit-small-subordinate")
permit (
  principal is Geekofio::Agent,
  action == Geekofio::Action::"createSubordinate",
  resource
)
when { resource in principal && context.withinParentBudget && !context.aboveApprovalBudget };

// Charter 3.3, forbidden tier
@id("forbid-forbidden-tier")
forbid (
  principal,
  action in Geekofio::Action::"Forbidden",
  resource
);
