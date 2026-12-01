# @time-calculation/common

What every state's Time Comp pages share: the feature's routes and the
resident list and resident page building blocks. Each state's pages live in their own package, such as
`libs/@time-calculation/us-az`, and the staff app mounts the current tenant's.

## Tests, lint and typecheck

```bash
nx test @time-calculation/common
nx lint @time-calculation/common --fix
nx typecheck @time-calculation/common
```
