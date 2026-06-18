# Jupyter Notebook Cleaner

Prepare Jupyter notebooks for version control. Use when the user wants to "clean",
"strip outputs from", "tidy", or "commit" a `.ipynb` file, or complains about
noisy notebook diffs.

## Why notebooks need cleaning

Raw `.ipynb` files store cell outputs, execution counts, and metadata inline.
This produces enormous, unreviewable git diffs and can leak data or credentials
embedded in output. Clean before every commit.

## What to remove

1. **Outputs** — all `outputs` arrays emptied.
2. **Execution counts** — `execution_count` reset to `null`.
3. **Transient metadata** — `metadata.execution`, `metadata.collapsed`,
   scroll state, widget state.
4. **Dead cells** — empty cells and commented-out scratch blocks (ask first if
   a cell looks intentional).
5. **Secrets** — flag any API key, token, or password found in source or output
   and stop; do not silently commit.

## Preferred: nbstripout

If the repo can adopt tooling, wire it once and never think about it again:

```bash
pip install nbstripout
nbstripout --install            # adds a git filter for this repo
# or strip explicitly:
nbstripout notebooks/*.ipynb
```

Add to `.gitattributes`:

```
*.ipynb filter=nbstripout
```

## Manual / programmatic cleaning

When tooling is not available, clean with `nbformat`:

```python
import nbformat

nb = nbformat.read('analysis.ipynb', as_version=4)
for cell in nb.cells:
    if cell.cell_type == 'code':
        cell.outputs = []
        cell.execution_count = None
        cell.metadata.pop('execution', None)
        cell.metadata.pop('collapsed', None)
# drop empty cells
nb.cells = [c for c in nb.cells if c.source.strip()]
nbformat.write(nb, 'analysis.ipynb')
```

## Optional formatting

If the project uses formatters, apply them to notebook code cells:

```bash
pip install "black[jupyter]" isort
black analysis.ipynb
```

## Checklist

- [ ] All outputs stripped and execution counts reset.
- [ ] No secrets remain in source or output.
- [ ] Empty/dead cells removed (after confirming intent).
- [ ] Notebook still runs top-to-bottom (`Restart & Run All`) if executable.
- [ ] Consider installing `nbstripout` so this never regresses.
