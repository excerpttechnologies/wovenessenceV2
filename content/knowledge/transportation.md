---
title: Transportation, LR booking and dispatch
module: logistics
source: content/knowledge/transportation.md
tags: transport, transporter, vehicle, driver, route, dispatch, delivery, lr, consignment, freight
---

# Transportation

## Masters first

The Transportation menu holds:

- **Vehicle Master** - registration and capacity details.
- **Driver Master** - driver identity and licence details.
- **Route Master** - the lanes dispatches follow.
- **Dispatch** - loads consignments onto a vehicle, driver and route.

**Masters > Transport Master** defines the transporters used for LR booking and
freight.

## Booking a consignment

**Purchase > Goods Received** (the delivery screen at
`/admin/transport/delivery`) books a consignment against a transporter and issues
an LR number such as `LR/26/001`. It records the party, goods, weight or quantity
and freight.

## Dispatch

**Transportation > Dispatch** picks a vehicle, driver and route, and claims
consignments that no other dispatch has taken. A dispatch is the load sheet the
driver carries.

- Editing a dispatch changes Vehicle, Driver, Route, Party and Status only.
- To change which consignments it carries, delete the dispatch - which releases
  every consignment back into the picker - and raise it again.
- A consignment already claimed by another dispatch does not appear in the
  picker.

## Freight and GST

Freight GST is 5%, split evenly into CGST and SGST at 2.5% each for intra-state
movements. The rate that applied is stored on each document, so changing the
master later never rewrites history.

