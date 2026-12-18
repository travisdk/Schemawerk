// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { Check, ChevronDown } from 'lucide-react';
import { useCallback, useId, useRef, useState, type ReactNode } from 'react';
import { Icon } from './icons';
import { useDismiss } from './useDismiss';
import { useFitInWindow } from './useFitInWindow';

interface DropdownProps {
  readonly label: ReactNode;
  /** Tilgængeligt navn, hvis det skal være andet end den synlige tekst. */
  readonly ariaLabel?: string;
  readonly icon?: string;
  readonly title?: string;
  readonly disabled?: boolean;
  readonly popup: 'menu' | 'true';
  readonly align?: 'start' | 'end';
  readonly panelClassName?: string;
  readonly panelRole?: string;
  readonly panelLabel?: string;
  children(close: () => void): ReactNode;
}

/** Knap med et panel der lukker ved klik udenfor eller Escape. */
export function Dropdown(props: DropdownProps) {
  const {
    label,
    ariaLabel,
    icon,
    title,
    disabled,
    popup,
    align = 'start',
    panelClassName,
    panelRole,
    panelLabel,
    children,
  } = props;
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const panel = useFitInWindow(open);
  useDismiss(
    open,
    root,
    useCallback(() => setOpen(false), []),
  );

  return (
    <div className="dmx-menu" ref={root}>
      <button
        type="button"
        className={open ? 'dmx-button dmx-open' : 'dmx-button'}
        aria-label={ariaLabel}
        aria-haspopup={popup}
        aria-expanded={open}
        aria-controls={panelId}
        title={title}
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
      >
        <Icon name={icon} />
        {label}
        <ChevronDown className="dmx-caret" size={14} strokeWidth={2} aria-hidden="true" />
      </button>
      {open && !disabled && (
        <div
          ref={panel}
          className={`dmx-menu-list dmx-menu-${align} ${panelClassName ?? ''}`}
          role={panelRole}
          aria-label={panelLabel}
          id={panelId}
        >
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

export interface MenuItem {
  readonly id: string;
  readonly label: string;
  readonly hint?: string;
  readonly icon?: string;
  /** Et billede af resultatet i stedet for ikonet; laves først, når menuen vises. */
  image?(): string | null;
  /** Forklarende linje under navnet (indgår ikke i det tilgængelige navn). */
  readonly description?: string;
  readonly disabled?: boolean;
  /** Hvorfor punktet er grått; vises som undertekst og tooltip. */
  readonly disabledReason?: string;
  /** Afkrydsning: valg (menuitemradio) eller, uden for radiomenuer, til/fra (menuitemcheckbox). */
  readonly checked?: boolean;
  /** Overskrift over punktet, der starter en ny sektion. */
  readonly section?: string;
  /** Skillelinje over punktet (en ny gruppe uden overskrift). */
  readonly separator?: boolean;
  onSelect(): void;
}

interface MenuProps {
  readonly label: string;
  readonly ariaLabel?: string;
  readonly icon?: string;
  readonly title?: string;
  readonly items: readonly MenuItem[];
  readonly align?: 'start' | 'end';
  readonly wide?: boolean;
  /** Menuknappen er slået fra (fx en gruppe hvor ingen handling kan bruges nu). */
  readonly disabled?: boolean;
  onClose?(): void;
}

/** Ikonet til et punkt: et billede, en afkrydsning eller punktets eget ikon. */
function EntryIcon({
  item,
  image,
  marked,
}: {
  readonly item: MenuItem;
  readonly image: string | null;
  readonly marked: boolean;
}) {
  return (
    <span className="dmx-menu-icon" aria-hidden="true">
      {image ? (
        <img src={image} alt="" />
      ) : marked ? (
        item.checked && <Check size={15} strokeWidth={2.2} />
      ) : (
        <Icon name={item.icon} />
      )}
    </span>
  );
}

function entryRole(item: MenuItem, radio: boolean | undefined) {
  if (radio) return 'menuitemradio';
  return item.checked !== undefined ? 'menuitemcheckbox' : 'menuitem';
}

/** Ét punkt i en menu: ikon, navn (+ beskrivelse) og genvej/endelse. */
export function MenuEntry(props: {
  readonly item: MenuItem;
  readonly radio?: boolean;
  onClick(): void;
}) {
  const { item, radio } = props;
  const toggle = !radio && item.checked !== undefined;
  const [image] = useState(() => item.image?.() ?? null);
  const reason = item.disabled ? item.disabledReason : undefined;
  const description = reason ?? item.description;
  return (
    <>
      {item.separator && !item.section && <div className="dmx-menu-separator" role="separator" />}
      {item.section && (
        <div className="dmx-menu-section" role="presentation">
          {item.section}
        </div>
      )}
      <button
        type="button"
        role={entryRole(item, radio)}
        aria-checked={radio || toggle ? Boolean(item.checked) : undefined}
        aria-label={description ? item.label : undefined}
        title={reason}
        className={image ? 'dmx-menu-item dmx-menu-item-pictured' : 'dmx-menu-item'}
        disabled={item.disabled}
        onClick={props.onClick}
      >
        <EntryIcon item={item} image={image} marked={radio || toggle} />
        <span className="dmx-menu-text">
          <span className="dmx-menu-label">{item.label}</span>
          {description && <span className="dmx-menu-description">{description}</span>}
        </span>
        {item.hint && <kbd className="dmx-menu-hint">{item.hint}</kbd>}
      </button>
    </>
  );
}

/** Rullemenu med ikoner, beskrivelser og genveje. */
export function Menu({
  label,
  ariaLabel,
  icon,
  title,
  items,
  align,
  wide,
  disabled,
  onClose,
}: MenuProps) {
  return (
    <Dropdown
      label={label}
      disabled={disabled === true}
      {...(ariaLabel ? { ariaLabel } : {})}
      {...(icon ? { icon } : {})}
      {...(title ? { title } : {})}
      {...(align ? { align } : {})}
      {...(wide ? { panelClassName: 'dmx-menu-wide' } : {})}
      popup="menu"
      panelRole="menu"
    >
      {(close) =>
        items.map((item) => (
          <MenuEntry
            key={item.id}
            item={item}
            onClick={() => {
              close();
              item.onSelect();
              onClose?.();
            }}
          />
        ))
      }
    </Dropdown>
  );
}
