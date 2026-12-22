import { CheckCheck, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from "react";
import { Dropdown } from "@/components/Dropdown";
import { PageTitle } from "@/components/PageTitle";
import { stageLabel } from "@/config/stages";
import type { DealStage } from "@/lib/api/client";
import type { Deal } from "@/lib/api/crm";

export type ButtonVariant = "primary" | "secondary" | "field";

const BUTTON_STYLES: Record<ButtonVariant, string> = {
  primary: "bg-black text-white shadow-md hover:bg-neutral-800 disabled:bg-neutral-200 disabled:text-neutral-400 disabled:shadow-none",
  secondary: "border border-neutral-300 bg-white/70 text-black backdrop-blur hover:border-black disabled:text-neutral-400",
  // Team review (21 Dec): looks like an input box; on hover a full black edge (never grey), and no growing.
  field: "border border-neutral-300 bg-neutral-50 text-black transition-colors hover:border-black hover:bg-white disabled:text-neutral-400 disabled:hover:border-neutral-300 disabled:hover:bg-neutral-50",
};

export function Button({ variant = "primary", className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant }) {
  return (
    <button
      className={`${variant === "field" ? "" : "press "}inline-flex h-10 items-center justify-center gap-2 rounded-full px-5 text-sm font-medium whitespace-nowrap disabled:cursor-not-allowed ${BUTTON_STYLES[variant]} ${className}`}
      {...props}
    />
  );
}

/** Stagger index for the `animate-enter` utility. */
export const enterDelay = (index: number) => ({ "--enter-index": index }) as CSSProperties;

/** The title goes up into the top bar (usability review, 18 Dec); the row here keeps only the subtitle and the actions. */
export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <>
      <PageTitle>{title}</PageTitle>
      {(subtitle || children) && (
        // Above the content below, so a menu opened from the header (Products → Import / export) isn't hidden behind it.
        <header className="animate-enter relative z-20 mb-4 flex flex-wrap items-center justify-between gap-4">
          {/* Phone and tablet (team review, 22 Dec): no subtitle line, e.g. "A contact is added with its first deal". */}
          <div>{subtitle && <p className="text-sm text-neutral-500 max-lg:hidden">{subtitle}</p>}</div>
          {children}
        </header>
      )}
    </>
  );
}

interface StatCardProps {
  label: string;
  value: ReactNode;
  index?: number;
  icon?: LucideIcon;
  /** Where the number leads, e.g. the Inbox; the card becomes a link. */
  href?: string;
}

/** Card headings across the app (usability review, 18 Dec): black, bold capitals, one style everywhere. */
export const CAPS_LABEL = "text-xs font-bold tracking-wide text-black uppercase";

export function StatCard({ label, value, index = 0, icon: Icon, href }: StatCardProps) {
  const Box = href ? Link : "div";
  return (
    // No href="" on a plain card (React warns about an empty link); a card with a link gets it.
    <Box href={href!} className="group animate-enter lift panel flex items-center gap-3 p-4" style={enterDelay(index)}>
      {Icon && (
        <span className="hidden size-10 shrink-0 place-items-center rounded-full border border-neutral-200 transition-all sm:grid duration-500 group-hover:rotate-[-8deg] group-hover:border-black group-hover:bg-black group-hover:text-white">
          <Icon className="size-4" />
        </span>
      )}
      <div className="min-w-0 flex-1">
        {/* Long labels wrap to two lines on a phone instead of being cut off. */}
        <p className={`line-clamp-2 sm:truncate ${CAPS_LABEL}`}>{label}</p>
        <div className="mt-0.5 truncate text-xl font-semibold tracking-tight tabular-nums sm:text-2xl">{value}</div>
      </div>
    </Box>
  );
}

/** Pill-shaped switch between a few options, like Day / Week / Month. */
/** Usability review (18 Dec): every tab switch reads the same: 12 px, semibold, CAPITALS, dark grey (black when chosen). */
// The bell's two tabs (team review, 22 Dec): on a phone tighter letters and padding, and a long label wraps rather
// than being cut ("Needs attenti…").
const FILL_TAB = "min-w-0 flex-1 basis-0 justify-center px-1 text-center tracking-normal max-sm:text-[11px] sm:px-3.5 sm:tracking-wide sm:whitespace-nowrap";
/** Moves a chip to the middle of its scrolling row, so the tabs beside it come into view (team review, 22 Dec). */
function centerChip(chip: HTMLElement, behavior: ScrollBehavior) {
  const row = chip.parentElement;
  row?.scrollTo({ left: chip.offsetLeft - (row.clientWidth - chip.offsetWidth) / 2, behavior });
}

/** The chosen chip, when it is out of view (e.g. a remembered tab after a refresh), scrolls in; one in view stays put. */
function keepChipInView(chip: HTMLElement | null) {
  const row = chip?.parentElement;
  if (chip && row && (chip.offsetLeft < row.scrollLeft || chip.offsetLeft + chip.offsetWidth > row.scrollLeft + row.clientWidth)) centerChip(chip, "instant");
}

const TABS_ROW = "scroll-thin flex flex-wrap gap-y-1 rounded-3xl p-1 sm:flex-nowrap sm:overflow-x-auto sm:rounded-full";

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  label,
  fill = false,
  phoneChips = false,
}: {
  options: readonly { id: T; label: string; icon?: LucideIcon }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  /** The tabs share the whole width equally, each label centred, with even space all round (e.g. the bell's two tabs). */
  fill?: boolean;
  /** Phone and tablet: the tabs as a sideways-scrolling row of chips, the count raised beside each name ("All ⁸"). */
  phoneChips?: boolean;
}) {
  const isMany = !fill && options.length > 3;
  // From a phone to a tablet the row gives way to a dropdown (many tabs) or to the chips (phoneChips).
  const isRowLaptopOnly = isMany || (phoneChips && !fill);
  const row = (
    // Phone (usability review, 18 Dec): tabs that don't fit wrap onto a second line (every tab visible and tappable)
    // instead of hiding in a pill that has to be swiped sideways; from a tablet up they sit on one line.
    <div className={`max-w-full bg-black/5 ${fill ? "flex w-full gap-1 overflow-hidden rounded-full p-1.5" : TABS_ROW} ${isRowLaptopOnly ? "hidden lg:flex" : ""}`} role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.id}
          onClick={() => onChange(option.id)}
          aria-pressed={value === option.id}
          className={`press flex items-center gap-1.5 rounded-full py-1.5 ${fill ? FILL_TAB : "shrink-0 px-3.5 tracking-wide whitespace-nowrap"} text-xs font-semibold uppercase ${value === option.id ? "bg-white text-black shadow-sm" : "text-neutral-700 hover:text-black"}`}
        >
          {option.icon && <option.icon className="size-3.5 shrink-0" />} <span className={fill ? "max-sm:leading-tight" : "truncate"}>{option.label}</span>
        </button>
      ))}
    </div>
  );
  if (phoneChips && !fill) {
    // Team review (22 Dec): the tab bar look of Settings and Personal Information (PhoneTabBar): plain words in a white
    // bar that scrolls sideways, the chosen one black with a dot under it. A click also moves it to the middle, so the
    // next tab comes into view without swiping (a mouse can't swipe).
    return (
      <>
        <div className="panel scroll-thin relative flex w-full gap-1 overflow-x-auto px-2 py-1.5 [background:#fff] lg:hidden" role="group" aria-label={label}>
          {options.map((option) => {
            const [, name = option.label, count] = option.label.match(/^(.*?)\s*\((\d+)\)$/) ?? [];
            const isOn = value === option.id;
            return (
              <button
                key={option.id}
                ref={isOn ? keepChipInView : undefined}
                type="button"
                onClick={(event) => (onChange(option.id), centerChip(event.currentTarget, "smooth"))}
                aria-pressed={isOn}
                className={`press flex min-w-fit flex-1 shrink-0 flex-col items-center gap-1 rounded-2xl px-3 pt-2 pb-1 text-[13px] whitespace-nowrap transition-colors ${isOn ? "font-semibold text-black" : "text-neutral-400 hover:text-black"}`}
              >
                <span>
                  {name}
                  {count && <sup className="ml-0.5 text-[10px]">{count}</sup>}
                </span>
                <span className={`size-1 rounded-full ${isOn ? "bg-black" : "bg-transparent"}`} />
              </button>
            );
          })}
        </div>
        {row}
      </>
    );
  }
  if (!isMany) return row;
  // Team review (22 Dec): more than three tabs don't fit a phone or tablet: there they are one dropdown (like Settings),
  // from a laptop up the row of tabs.
  return (
    <>
      <div className="w-full sm:w-72 lg:hidden">
        <Dropdown
          label={label}
          value={value}
          options={options.map((option) => ({ value: option.id, label: option.label }))}
          onChange={(next) => onChange(next as T)}
          className="glass h-10 w-full rounded-full px-4 text-sm font-semibold tracking-wide text-black shadow-sm outline-none hover-white"
        />
      </div>
      {row}
    </>
  );
}

export function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join("");
}

const AVATAR_SIZE = { sm: "size-6 text-[10px]", md: "size-8 text-xs", lg: "size-12 text-base" } as const;

export function Avatar({ name, size = "sm", inverted = false }: { name: string; size?: keyof typeof AVATAR_SIZE; inverted?: boolean }) {
  const sizeStyle = AVATAR_SIZE[size];
  const colourStyle = inverted ? "bg-black text-white ring-2 ring-white" : "bg-neutral-200 text-neutral-800 ring-2 ring-white";
  return (
    <span className={`inline-grid shrink-0 place-items-center rounded-full font-semibold transition-transform duration-500 hover:scale-110 ${sizeStyle} ${colourStyle}`} title={name}>
      {initialsOf(name)}
    </span>
  );
}

export function StageTag({ stage }: { stage: DealStage }) {
  const isWon = stage === "WON";
  return (
    <span className={`inline-flex h-7 cursor-default items-center rounded-full px-3 text-xs font-medium transition-colors hover:bg-black hover:text-white ${isWon ? "bg-black text-white" : "bg-neutral-100 text-black"}`}>
      {stageLabel(stage)}
    </span>
  );
}

/** One small pill for the state that matters most on a deal: opted out, or the AI paused. */
export function DealFlag({ deal }: { deal: Pick<Deal, "opted_out_at" | "ai_enabled" | "stage"> }) {
  if (deal.opted_out_at) return <span className="shrink-0 rounded-full bg-black px-2.5 py-1 text-[10px] font-semibold text-white">Opted out</span>;
  if (!deal.ai_enabled && deal.stage !== "WON" && deal.stage !== "LOST")
    return <span className="shrink-0 rounded-full border border-black px-2.5 py-1 text-[10px] font-semibold">AI paused</span>;
  return null;
}

/** A card with a heading in black bold capitals, like Overview's (usability review, 18 Dec). It is a column, so a card
 * stretched to its row's height (className "h-full") can let one part fill the rest. */
export function Section({ title, action, children, index = 0, className = "" }: { title: string; action?: ReactNode; children: ReactNode; index?: number; className?: string }) {
  return (
    <section className={`animate-enter lift panel flex flex-col p-5 ${className}`} style={enterDelay(index)}>
      <div className="mb-4 flex shrink-0 items-center justify-between gap-3">
        <h2 className={CAPS_LABEL}>{title}</h2>
        {action}
      </div>
      {/* "section-body": a page that gives its cards a fixed height (the deal page) lets this part scroll inside the card,
          like Overview's lists. The -mx-2 / px-2 keeps rows' hover and focus rings from being cut at the sides. */}
      <div className="section-body scroll-thin -mx-2 flex min-h-0 flex-1 flex-col px-2">{children}</div>
    </section>
  );
}

/**
 * Label / value pairs in the app's table format (usability review, 18 Dec): one row per fact, the label in black bold
 * capitals on the left, the value beside it, dashed lines between rows and the white row hover. In a narrow card (or on
 * a phone) the label sits above the value. Empty values are skipped.
 */
export function DetailList({ items }: { items: [label: string, value: ReactNode][] }) {
  return (
    // @container: the card's own width decides (a narrow 1/3 card stacks label over value, like a phone).
    <dl className="@container divide-y divide-dashed divide-neutral-200">
      {items
        .filter(([, value]) => value !== undefined && value !== null && value !== false && value !== "")
        .map(([label, value]) => (
          <div key={label} className="grid min-w-0 grid-cols-1 gap-1 rounded-2xl px-4 py-3 transition-colors hover-white @md:grid-cols-[11rem_1fr] @md:items-center @md:gap-4">
            <dt className={CAPS_LABEL}>{label}</dt>
            {/* A long name or email with no spaces breaks onto the next line instead of running off the row. */}
            <dd className="min-w-0 text-sm font-medium wrap-anywhere">{value}</dd>
          </div>
        ))}
    </dl>
  );
}

/** ✓✓ beside a buyer's name once they confirmed their details in the chat (#179, §2.3); nothing until then. */
export function ConfirmedTick({ confirmed }: { confirmed: boolean | null | undefined }) {
  if (!confirmed) return null;
  return <CheckCheck className="size-3.5 shrink-0" aria-label="Confirmed by the buyer" />;
}

/** A read that failed: the backend's own message. */
/** Also what a role sees on a page it may not open, with the backend's reason ("requires role manager"), 21 Dec. */
export function ErrorState({ message }: { message: string }) {
  return (
    <div className="animate-enter panel py-16 text-center">
      <p className="font-medium">Couldn&apos;t load this</p>
      <p className="mt-1 text-sm text-neutral-500">{message}</p>
    </div>
  );
}

export function LoadingState() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading">
      <div className="h-12 w-64 animate-pulse rounded-full bg-neutral-300/50" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((index) => (
          <div key={index} className="h-[74px] animate-pulse rounded-[1.75rem] bg-white/60" />
        ))}
      </div>
      <div className="h-64 animate-pulse rounded-[1.75rem] bg-white/50" />
    </div>
  );
}
