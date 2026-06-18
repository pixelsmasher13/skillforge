# React Component Builder

Scaffold production-ready React components in TypeScript. Use this skill whenever
the user asks to "create", "add", or "scaffold" a React component.

## When to use

- The user wants a new UI component (button, modal, card, form, etc.).
- The user asks to convert a design, mockup, or description into a component.
- The user wants tests or stories added alongside an existing component.

## Output contract

For a component named `Foo`, generate this co-located structure:

```
Foo/
  index.ts          // re-export: export { Foo } from './Foo'
  Foo.tsx           // the component
  Foo.test.tsx      // unit tests (React Testing Library)
  Foo.module.css    // scoped styles (omit if the project uses Tailwind)
```

If the repository already has a component convention (single-file, `styled-components`,
Tailwind, etc.), match it instead of imposing this layout. Detect by inspecting a
sibling component before generating.

## Component rules

1. **Typed props.** Define an exported `FooProps` interface. Never use `any`.
   Prefer discriminated unions over boolean flag soup.
2. **Function components only.** Use hooks; no class components.
3. **Accessibility first.** Real semantic elements, `aria-*` where needed, keyboard
   handlers for interactive non-button elements, visible focus states.
4. **No premature memoization.** Add `memo`/`useCallback` only when a measured
   re-render problem exists.
5. **Controlled by default.** Inputs accept `value` + `onChange`; expose an
   uncontrolled escape hatch only when asked.

## Template

```tsx
import { type ReactNode } from 'react';
import styles from './Foo.module.css';

export interface FooProps {
  /** Visible label. */
  label: string;
  /** Click handler. */
  onClick?: () => void;
  children?: ReactNode;
}

export function Foo({ label, onClick, children }: FooProps) {
  return (
    <button type="button" className={styles.root} onClick={onClick}>
      <span>{label}</span>
      {children}
    </button>
  );
}
```

## Test template

```tsx
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Foo } from './Foo';

describe('Foo', () => {
  it('renders its label', () => {
    render(<Foo label="Save" />);
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument();
  });

  it('fires onClick', async () => {
    const onClick = vi.fn();
    render(<Foo label="Save" onClick={onClick} />);
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onClick).toHaveBeenCalledOnce();
  });
});
```

## Checklist before finishing

- [ ] Props interface exported and fully typed (no `any`).
- [ ] At least one render test and one interaction test.
- [ ] Accessible roles/labels verified via `getByRole`.
- [ ] Matches the repo's existing styling + file conventions.
- [ ] `index.ts` re-exports the component.
