# Architecture decision records

Each record captures one decision that is already in the code. The records do
not propose new work. They explain why the code looks the way it does, so a
future change does not undo it by accident.

| ID                                            | Decision                                                         | Status   |
| --------------------------------------------- | ---------------------------------------------------------------- | -------- |
| [0001](0001-vanilla-threejs-no-build.md)      | Keep vanilla JavaScript and Three.js, with no build step         | Accepted |
| [0002](0002-vendored-three-and-import-map.md) | Vendor Three.js r160 locally and load it with an import map      | Accepted |
| [0003](0003-quality-tiers.md)                 | Use four fixed quality tiers with downgrade-only auto adjustment | Accepted |
| [0004](0004-disposal-ownership.md)            | The code that creates a GPU resource disposes it                 | Accepted |
| [0005](0005-lint-and-format-scope.md)         | Add ESLint and Prettier checks with a limited format scope       | Accepted |

## Format

Each record has the same parts: status, date, context, decision, consequences.
A record is not edited after it is accepted. A later decision gets a new
record and the old one is marked "Superseded by NNNN".
