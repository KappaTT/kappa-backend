# Sample alumni data

Fake people for testing the alumni search locally (`yarn sync-alumni --sample`). The columns match the
real spreadsheet's `master` and `Employment` tabs. Nobody here is real.

The rows cover the cases the sync has to handle:

| Record   | Case                                                                         |
| -------- | ---------------------------------------------------------------------------- |
| TT-9001  | Jobs from the Employment tab, an internship plus a current full-time job     |
| TT-9002  | Misspelled major ("Mechanical Engineeering") that should normalize to MechE  |
| TT-9003  | Fall grad, several people share Texas Instruments                            |
| TT-9004  | No Employment rows yet, so jobs come from the master columns                 |
| TT-9005  | Do_Not_Contact = TRUE, so their contact info must never reach the app        |
| TT-9006  | No personal email, so the Illinois email is used instead                     |
| TT-9007  | Grad year 2028, so excluded (not an alum yet)                                |
| TT-9008  | Unrecognized major ("Architecture") kept as typed                            |
