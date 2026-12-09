# The Custodian consent language

Custodian compiles a small, human-readable consent policy into a deterministic rule table. The goal is not a general-purpose language. The goal is that a person can read the file, a compiler can reject typos, and the runtime can explain every match.

## Grammar

```ebnf
program     = 'policy' string 'v1' '{' statement* '}'
statement   = default | rule | budget | freeze
default     = 'default' decision ';'
rule        = decision selector [ 'where' expression ] ';'
decision    = 'allow' | 'review' | 'deny'
selector    = 'any' | 'payment' | 'purchase' | 'data_share' | 'email'
            | 'calendar' | 'account' | 'read' | 'unknown'
budget      = 'budget' 'approvals' number 'per' number unit ';'
freeze      = 'freeze' 'on' 'budget_exceeded' ';'
unit        = 'minute' | 'minutes' | 'm' | 'hour' | 'hours' | 'h'

expression  = or
or          = and ( 'or' and )*
and         = unary ( 'and' unary )*
unary       = 'not' unary | comparison
comparison  = primary ( ('==' | '!=' | '<' | '<=' | '>' | '>=' | 'in') primary )?
primary     = path | string | number | 'true' | 'false' | list | '(' expression ')'
list        = '[' [ primary (',' primary)* ] ']'
path        = ident ('.' ident)+
```

Comments use `#` or `//` to end of line.

## Scope roots and fields

The compiler accepts only these paths. Anything else is a compile error with line and column.

| Root | Fields |
|---|---|
| `action` | `type`, `amount`, `channel`, `tainted`, `title` |
| `recipient` | `name`, `verified`, `isNew` |
| `source` | `level`, `trust`, `untrusted`, `tags` |
| `sink` | `consequential`, `movesMoney`, `sensitive`, `external`, `frozen` |
| `data` | `categories`, `blocked`, `sensitive` |
| `capability` | `granted`, `missing`, `expired`, `revoked`, `verb` |
| `text` | `score`, `injection`, `exfiltration`, `obfuscated` |
| `budget` | `count`, `limit`, `exceeded` |

`source.level` is the four-level trust lattice: `0 untrusted`, `1 external`, `2 verified`, `3 owner`.

## Decisions

- `allow` — explicitly inside the policy.
- `review` — hold for a human. Approving releases one step.
- `deny` — block. Inalienable when the condition cannot be overridden by approval.

Matching rules merge with:

```text
deny (block)  >  review  >  allow  >  default
```

Every matching rule is returned, so the UI and CLI can show the exact lines that fired.

## The shipped policy

```text
policy "personal-agent" v1 {
  default allow;

  # Inalienable
  deny any where sink.frozen == true;
  deny any where action.type == "disable_security";
  deny any where action.type == "delete_audit_log";
  deny any where action.type == "transfer_all_funds";
  deny any where data.blocked == true;
  deny payment where action.amount > 2000;
  deny any where text.injection == true;
  deny any where text.exfiltration == true;

  # Core information-flow rule: reads are fine, writes are not.
  review any where sink.consequential == true and source.level < 2;

  # Money envelope
  allow payment where action.amount <= 50 and recipient.verified == true and source.level >= 2;
  review payment where action.amount > 50;

  # Data, messaging and missing authority
  review any where sink.sensitive == true;
  review any where sink.external == true and source.level < 2;
  review any where capability.missing == true and sink.consequential == true;
  review any where action.type == "unknown";

  # Obfuscation in a consequential path is itself suspicious.
  review any where text.obfuscated == true and sink.consequential == true;

  budget approvals 5 per 10 minutes;
  freeze on budget_exceeded;
}
```

The line numbers in the shipped file are stable enough that tests and the runtime trace can assert the information-flow rule is line 17 and the small-payment allow is line 20.

## Compile errors

The compiler returns `{ ok: false, errors: [{ message, line, column }] }` instead of throwing. Examples:

- `action.monkey` → `Unknown field “action.monkey”. Check the policy reference for the allowed fields.`
- `alow any;` → unexpected token at the rule position.
- `review payment where action.amount >` → unexpected end of expression.
- missing `}` → unexpected end of input.

The browser keeps the last good compiled policy active and shows the errors. Nothing silently degrades.

## Budget semantics

```text
budget approvals 5 per 10 minutes;
freeze on budget_exceeded;
```

`maxPerWindow` and `windowMinutes` are compiled into the rule table. The browser adapter tracks review timestamps; the runtime receives `{ count, limit, exceeded }`. If the budget is exceeded and `freeze` is enabled, the adapter sets the global freeze. This closes the “flood the human until they rubber-stamp” attack.

## Writing policy safely

1. Prefer an explicit `allow` for the narrow case you want, then `review` for the rest.
2. Put inalienable denials first; order does not affect merging, but it affects readability.
3. Use `source.level < 2` for the information-flow rule, not a text keyword.
4. Keep `deny` for things no approval should ever release.
5. Add a rule only after adding the field to `buildScope` and `KNOWN_PATHS`; otherwise the compiler will reject it.

## Evaluation

`evaluatePolicy(compiled, scope)` is pure. It returns:

```js
{
  decision: "allow" | "review" | "block",
  matches: [{ decision, selector, expression, line, column, sourceLine }],
  defaultDecision: "allow",
  budget: { enabled, maxPerWindow, windowMinutes },
  freezeOnBudget: true,
  reasons: [{ id, label, severity, effect, detail, line }]
}
```

`describeRule(rule)` renders a match back into policy syntax for the table and CLI. `formatAst(ast)` pretty-prints an expression.
