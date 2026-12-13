import type { ComponentProps } from "react";
import { TLink } from "./shell";

type Props = { title: string; sub?: string; tone?: "dark" | "lime" | "paper"; cursor?: string };

export function LabelLink({ href, title, sub, tone = "paper", cursor }: Props & { href: string }) {
  return (
    <TLink href={href} className={`label-btn magnetic ${tone}`} data-cursor={cursor ?? "open"}>
      <span className="txt">{title}{sub ? <small>{sub}</small> : null}</span>
      <span className="code" aria-hidden />
    </TLink>
  );
}

export function LabelButton({ title, sub, tone = "paper", cursor, ...rest }: Props & ComponentProps<"button">) {
  return (
    <button className={`label-btn magnetic ${tone}`} data-cursor={cursor ?? "press"} {...rest}>
      <span className="txt">{title}{sub ? <small>{sub}</small> : null}</span>
      <span className="code" aria-hidden />
    </button>
  );
}
