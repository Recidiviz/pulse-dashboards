-- Each state the module serves has its own database. POSTGRES_DB creates the
-- first; this script, which the image runs once on first start, creates the
-- rest. Add a line when the module gains a state.
CREATE DATABASE "module-TimeCalculation-us_nv";
