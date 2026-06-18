# Pandas Exploratory Data Analysis

Drive a structured first pass over a pandas DataFrame. Use when the user loads a
dataset and wants to "explore", "understand", "profile", or "look at" the data
before modeling.

## Workflow

Run these phases in order. Show output and comment on what it means — never dump
code without interpreting the result.

### 1. Shape & schema

```python
df.shape
df.info()
df.head(10)
df.dtypes.value_counts()
```

Flag: wrong dtypes (numbers stored as `object`, dates as strings), unexpected
row/column counts.

### 2. Missingness

```python
na = df.isna().mean().sort_values(ascending=False)
na[na > 0]
```

Decide per column: drop, impute (median/mode), or treat missingness as signal.
Never silently `dropna()` the whole frame.

### 3. Numeric distributions

```python
df.describe().T
# look for: min/max outside plausible range, std == 0 (constant), huge skew
df.select_dtypes('number').skew().sort_values()
```

### 4. Categorical cardinality

```python
for col in df.select_dtypes('object').columns:
    n = df[col].nunique()
    print(f'{col}: {n} unique')
    if n <= 20:
        print(df[col].value_counts(dropna=False).head(10))
```

Flag: free-text masquerading as categorical, high-cardinality IDs, inconsistent
casing/whitespace (`'US'` vs `'us '`).

### 5. Duplicates & keys

```python
df.duplicated().sum()
# if a key column is claimed unique, verify it:
df['id'].is_unique
```

### 6. Relationships

```python
df.select_dtypes('number').corr(numeric_only=True)
```

Note strong correlations (possible leakage or redundancy). For target analysis,
group by the target and compare feature means.

## Gotchas to always check

- **Chained assignment**: prefer `.loc[]`; avoid `SettingWithCopyWarning`.
- **Silent dtype coercion**: `pd.to_numeric(s, errors='coerce')` then count new NaNs.
- **Datetime parsing**: pass explicit `format=` when possible; check timezone.
- **Memory**: `df.memory_usage(deep=True)` on wide/string-heavy frames; downcast.
- **Imbalance**: for classification targets, always print class balance.

## Deliverable

End with a short written summary: dataset shape, columns needing cleaning, missing
data strategy, candidate target/features, and 2–3 concrete next steps.
