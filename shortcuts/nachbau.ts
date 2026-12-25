// Spielt einen Kurzbefehl mit erfundenen Messwerten durch. Nur für Tests: Er zeigt, ob die Logik stimmt,
// nicht, ob iOS jede Aktion genauso ausführt.
import { createHash } from "node:crypto";

type Ref = { Type: string; OutputUUID?: string; VariableName?: string };
type Params = Record<string, unknown> & { UUID?: string };
type Action = { WFWorkflowActionIdentifier: string; WFWorkflowActionParameters: Params };
export type Sample = { type: string; start: Date; end: Date; value: string | number; source: string; unit?: string };
export type Sent = { url: string; headers: Record<string, string>; body: string };
type World = {
  now: Date;
  samples: Sample[];
  key?: string;
  respond?: (sent: Sent) => unknown;
  /** Antwort des Empfangs auf die Frage, was fehlt. */
  next?: unknown;
};

const pad = (n: number) => String(n).padStart(2, "0");
const dayOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const midnight = (d: Date, offset = 0) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + offset);

export function run(workflow: { WFWorkflowActions: unknown[] }, world: World) {
  const actions = workflow.WFWorkflowActions as Action[];
  const results = new Map<string, unknown>();
  const variables = new Map<string, unknown>();
  const sent: Sent[] = [];
  const asked: Sent[] = [];
  const notes: string[] = [];
  let shown = "";

  const list = (v: unknown) => (Array.isArray(v) ? v : v === undefined || v === "" ? [] : [v]);
  const single = (v: unknown[]) => (v.length === 1 ? v[0] : v);
  const read = (ref: Ref) => (ref.Type === "Variable" ? variables.get(ref.VariableName!) : results.get(ref.OutputUUID!));
  const attached = (p: unknown) => read((p as { Value: Ref }).Value);
  const asText = (v: unknown): string =>
    v === undefined ? "" : Array.isArray(v) ? v.map(asText).join("\n") : v instanceof Date ? v.toISOString()
      : typeof v === "object" ? JSON.stringify(v) : String(v);
  const refsIn = (p: unknown) => Object.values((p as { Value: { attachmentsByRange: Record<string, Ref> } }).Value.attachmentsByRange);
  const asDate = (p: unknown) => read(refsIn(p)[0]!) as Date;
  const render = (p: unknown): string => {
    if (typeof p === "string") return p;
    const { string, attachmentsByRange } = (p as { Value: { string: string; attachmentsByRange: Record<string, Ref> } }).Value;
    return [...string].map((c, i) => (c === "\uFFFC" ? asText(read(attachmentsByRange[`{${i}, 1}`]!)) : c)).join("");
  };

  function find(p: Params) {
    const [type, date] = (p.WFContentItemFilter as {
      Value: { WFActionParameterFilterTemplates: { Operator: number; Values: Record<string, unknown> }[] };
    }).Value.WFActionParameterFilterTemplates;
    const name = (type!.Values.Enumeration as { Value: string }).Value;
    const from = date!.Operator === 1003 ? (attached(date!.Values.Date) as Date) : new Date(+world.now - Number(date!.Values.Number) * 864e5);
    const to = date!.Operator === 1003 ? (attached(date!.Values.AnotherDate) as Date) : world.now;
    const found = world.samples.filter((s) => s.type === name && s.start >= from && s.start <= to)
      .sort((a, b) => +a.start - +b.start);
    // Bei Zahlen bricht iOS nur ab, wenn es sie noch nie gab. Beim Schlaf bricht der Nachbau immer ab, das ist der strengere Fall.
    const known = name !== "Sleep" && world.samples.some((s) => s.type === name);
    if (!found.length && !known && !p.WFHKSampleFilteringFillMissing) throw new Error(`Keine Daten: ${name}`);
    if (p.WFHKSampleFilteringGroupBy !== "Day") return found;
    const days = new Map<string, number[]>([[dayOf(from), []]]);
    for (const s of found) days.set(dayOf(s.start), [...(days.get(dayOf(s.start)) ?? []), Number(s.value)]);
    return [...days.values()].map((v) => ({ value: v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0 }));
  }

  function step(name: string, p: Params): unknown {
    switch (name) {
      case "date": return world.now;
      case "adjustdate": {
        const date = asDate(p.WFDate);
        if (p.WFAdjustOperation === "Get Start of Day") return midnight(date);
        const { Unit, Magnitude } = (p.WFDuration as { Value: { Unit: string; Magnitude: string } }).Value;
        const amount = Number(Magnitude) * (p.WFAdjustOperation === "Add" ? 1 : -1);
        return Unit === "days" ? midnight(date, amount) : new Date(+date + amount * 36e5);
      }
      case "format.date": {
        if (p.WFDateFormat === "VV") return "Europe/Berlin";
        const dates = list(read(refsIn(p.WFDate)[0]!)) as Date[];
        return single(dates.map((date) => (p.WFDateFormat === "yyyy-MM-dd" ? dayOf(date) : date.toISOString().replace(/[.]\d+/, ""))));
      }
      case "gettimebetweendates": return (+asDate(p.WFInput) - +asDate(p.WFTimeUntilFromDate)) / 1000;
      case "filter.health.quantity": return find(p);
      case "properties.health.quantity": {
        const samples = list(attached(p.WFInput)) as Sample[];
        if (!samples.length) throw new Error("Keine Messung zum Auslesen");
        return single(samples.map((sample) => ({
          Value: sample.value, "Start Date": sample.start, "End Date": sample.end, Source: sample.source, Unit: sample.unit ?? "count",
        })[p.WFContentItemPropertyName as string]));
      }
      case "getitemfromlist": return list(attached(p.WFInput))[0];
      case "nothing": return undefined;
      case "gettext": return render(p.WFTextActionText);
      case "text.match":
        return render(p.text).match(new RegExp(render(p.WFMatchTextPattern), p.WFMatchTextCaseSensitive ? "g" : "gi")) ?? undefined;
      case "text.replace": return render(p.WFInput).replaceAll(p.WFReplaceTextFind as string, p.WFReplaceTextReplace as string);
      case "text.combine": return list(attached(p.text)).map(asText).join((p.WFTextCustomSeparator as string) ?? "\n");
      case "statistics": {
        const numbers = list(attached(p.Input)).map(Number);
        return p.WFStatisticsOperation === "Maximum" ? Math.max(...numbers) : numbers.reduce((a, b) => a + b, 0);
      }
      case "number": return Number(p.WFNumberActionNumber);
      case "math": {
        const left = Number(attached(p.WFInput));
        const right = Number(typeof p.WFMathOperand === "string" ? p.WFMathOperand : attached(p.WFMathOperand));
        if (p.WFMathOperation === "÷") return left / right;
        if (p.WFMathOperation === "-") return left - right;
        throw new Error(`Rechenart fehlt im Nachbau: ${p.WFMathOperation}`);
      }
      case "round": return Math.round(Number(attached(p.WFInput)));
      case "setvariable": return void variables.set(p.WFVariableName as string, attached(p.WFInput));
      case "appendvariable":
        return void variables.set(p.WFVariableName as string, [...list(variables.get(p.WFVariableName as string)), ...list(attached(p.WFInput))]);
      case "downloadurl": {
        const items = (p.WFHTTPHeaders as { Value: { WFDictionaryFieldValueItems: { WFKey: unknown; WFValue: unknown }[] } }).Value.WFDictionaryFieldValueItems;
        const request = {
          url: render(p.WFURL),
          headers: Object.fromEntries(items.map((i) => [render(i.WFKey), render(i.WFValue)])),
          body: p.WFHTTPMethod === "GET" ? "" : asText(attached(p.WFRequestVariable)),
        };
        if (p.WFHTTPMethod === "GET") {
          asked.push(request);
          return world.next ?? { daysAgo: 1 };
        }
        sent.push(request);
        return world.respond?.(request) ?? { syncRunId: "1", rejected: [] };
      }
      case "count": return asText(attached(p.Input)).length;
      case "hash": return createHash("sha256").update(render(p.WFInput)).digest("hex");
      case "getvalueforkey": return (attached(p.WFInput) as Record<string, unknown> | undefined)?.[p.WFDictionaryKey as string];
      case "notification": return void notes.push(render(p.WFNotificationActionBody));
      case "showresult": return void (shown = render(p.Text));
      default: throw new Error(`Aktion fehlt im Nachbau: ${name}`);
    }
  }

  /** Führt die Aktionen von `from` bis vor `to` aus. */
  function block(from: number, to: number, depth = 1) {
    for (let i = from; i < to; i++) {
      const p = actions[i]!.WFWorkflowActionParameters;
      const name = actions[i]!.WFWorkflowActionIdentifier.replace("is.workflow.actions.", "");
      if (p.WFControlFlowMode === 0) {
        const end = actions.findIndex((a, j) => j > i && a.WFWorkflowActionParameters.GroupingIdentifier === p.GroupingIdentifier);
        if (name === "repeat.each") {
          for (const item of list(attached(p.WFInput))) {
            variables.set(depth === 1 ? "Repeat Item" : `Repeat Item ${depth}`, item);
            block(i + 1, end, depth + 1);
          }
        } else {
          const input = list(attached((p.WFInput as { Variable: unknown }).Variable));
          const holds = p.WFCondition === 4 ? asText(input) === p.WFConditionalActionString : input.length > 0 === (p.WFCondition === 100);
          if (holds) block(i + 1, end, depth);
        }
        i = end;
      } else {
        const input = i === 0 && world.key !== undefined ? { ...p, WFTextActionText: world.key } : p;
        results.set(p.UUID!, step(name, input));
      }
    }
  }

  let stopped = "";
  try {
    block(0, actions.length);
  } catch (error) {
    stopped = (error as Error).message;
  }
  return { sent, asked, notes, shown, stopped };
}
