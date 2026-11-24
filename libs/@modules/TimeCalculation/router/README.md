# Time Calculation router

`~@modules/TimeCalculation/router` is the Time Calculation module's tRPC
router, mounted by the Modules server as `TimeCalculation`. Every procedure
works on the database of the state named in the request's `StateCode` header,
read through `~@modules/TimeCalculation/prisma`, so Arizona and Nevada share
one API and each state's pages call the same procedures.
