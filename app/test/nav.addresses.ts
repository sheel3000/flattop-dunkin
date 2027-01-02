// Every address the dashboard has had, and where it lands now. Read by nav.test.ts (the source) and nav.draw.ts (the built app).
/** Where each old address lands: group > tab > part. A store or a finding sits in its group with no tab picked */
export const WAS: Record<string, string> = {
  "home": "Home > Overview", "home/ahead": "Home > Next 7 days", "home/worth": "Home > Worth a look", "home/ranks": "Home > Ranks", "home/food": "Buying > Food cost > Against 28%", "use": "Buying > Food cost > Should have used",
  "money": "Find money > Findings", "money/labor": "Find money", "money/use": "Find money", "money/bacon": "Find money", "money/questions": "Find money > Questions", "today": "Today > The day", "today/counter": "Today > The counter", "today/sofar": "Today > Today so far > Sales so far", "sales": "Today > The day",
  "profit": "Profit > By store > Every store", "profit/time": "Profit > By store > Over time", "profit/numbers": "Profit > By store > Royalty, rent and taxes",
  "stores": "Stores > Table > Every store", "stores/table": "Stores > Table > Every store", "stores/hours": "Stores > Table > Hours", "stores/days": "Stores > Over time", "stores/compare": "Stores > Compare", "stores/years": "Stores > Years", "stores/order": "Sales > How people order", "stores/100001": "Stores", "store/100001": "Stores",
  "labor": "Labor > Overview", "labor/week": "Labor > Overview", "labor/overtime": "Labor > Overtime", "labor/hours": "Labor > Busy hours", "schedule": "Labor > Schedule", "schedule/100001_2030-01-06": "Labor > Schedule",
  "items": "Sales > Items > Items", "items/items": "Sales > Items > Items", "items/menu": "Today > Today so far > Menu items today", "items/categories": "Sales > Items > Categories", "items/paid": "Sales > How it was paid", "items/offers": "Sales > Offers > Given away", "items/addons": "Sales > Items > Add-ons", "items/bring": "Sales > Offers > What they bring",
  "delivery": "Sales > Delivery apps > App sales", "delivery/keeps": "Sales > Delivery apps > What you keep", "delivery/quality": "Guests > Food quality signs",
  "orders": "Buying > Orders > What came", "orders/guide": "Buying > Orders > What to order", "stock": "Buying > Stock > Book stock", "stock/running": "Buying > Stock > Running stock", "stock/products": "Buying > Stock > Running stock", "stock/stores": "Buying > Stock > Running stock",
  "prices": "Buying > Prices > Price changes", "dcp": "Buying > National DCP > Invoices", "dcp/open": "Buying > National DCP > Still open", "dcp/bought": "Buying > National DCP > One store", "dcp/prices": "Buying > Prices > Price list", "dcp/moves": "Buying > Prices > Price changes", "claims": "Buying > Prices > To claim",
  "donuts": "Donuts > Overview > Billed", "donuts/suggest": "Donuts > Orders > Suggested", "donuts/orders": "Donuts > Orders > What came", "donuts/day": "Donuts > Overview > Billed", "donuts/stores": "Donuts > Overview > By store", "donuts/rung": "Donuts > Delivered and rung up > Compare", "donuts/count": "Donuts > Delivered and rung up > Count the case", "donuts/pilot": "Donuts > Delivered and rung up > Pilot", "donuts/products": "Donuts > Prices and fees > Products and fees", "donuts/prices": "Donuts > Prices and fees > Price for one piece", "donuts/earn": "Donuts > Prices and fees > What they earn", "donuts/back": "Donuts > Money back",
  "goals": "Profit > Goals", "results": "Profit > Results",
  "reviews": "Guests > Reviews", "reviews/inbox": "Guests > To answer", "reviews/stores": "Guests > By store", "reviews/topics": "Guests > Topics", "reviews/100001": "Guests",
  "data": "Settings > Data", "emails": "Settings > Emails", "settings": "Settings > Accounts > People", "settings/people": "Settings > Accounts > People", "settings/account": "Settings > Accounts > Your account",
  "money/hour": "Find money",
  "money/check": "Find money > What drives sales > Prices and visits",
  "money/speed": "Find money > What drives sales > Drive-thru speed",
  "money/overnight": "Find money > What drives sales > Overnight",
  "itemprofit": "Profit > By menu item > Every item",
  "itemprofit/stores": "Profit > By menu item > Who sells more",
  "itemprofit/prices": "Profit > By menu item > Offers and prices",
};
