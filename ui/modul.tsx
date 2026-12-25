import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requirePerson } from "../konto/sitzung";
import { getWatch } from "../konto/uhr";
import { watches } from "../konto/uhr-namen";
import { type Area, type Module, findModule, moduleHref, stageName } from "./bereiche";
import { List, Page, Row, Section, Tile } from "./bausteine";

const entry = (area: Area, module: Module) => ({
  name: module.name, detail: module.short, badge: { icon: module.icon, color: module.color },
  href: moduleHref(area, module), standalone: module.standalone, tag: module.href ? undefined : `Stufe ${module.stage}`,
});

export const ModuleRows = ({ area, slugs }: { area: Area; slugs?: string[] }) => (
  <List>{area.modules.filter(({ slug }) => !slugs || slugs.includes(slug)).map((module) => <Row key={module.slug} {...entry(area, module)} />)}</List>
);

export const ModuleTiles = ({ area }: { area: Area }) => area.modules.map((module) => <Tile key={module.slug} {...entry(area, module)} />);

type Props = { params: Promise<{ modul: string }> };

/** Seiten für alle Module eines Bereichs, die noch nicht gebaut sind. Eine echte Seite im selben Ordner geht vor. */
export function modulePages(areaHref: string) {
  const find = async (params: Props["params"]) => findModule(areaHref, (await params).modul);

  async function generateMetadata({ params }: Props): Promise<Metadata> {
    const found = await find(params);
    return { title: `${found?.module.name ?? "Nicht gefunden"} – Health Tracker` };
  }

  async function ModulePage({ params }: Props) {
    await requirePerson();
    const found = await find(params);
    if (!found) notFound();
    const { area, module } = found;
    const both = "Apple Watch und Garmin";
    const watch = module.source.includes(both) ? await getWatch() : undefined;
    return (
      <Page title={module.name} intro={`Gibt es noch nicht. Wir bauen es in Stufe ${module.stage}.`} back={area} badge={module}>
        <Section title="Das kommt">
          <List>{module.points.map((point) => <Row key={point} name={point} />)}</List>
        </Section>
        <Section title="Einzelheiten">
          <List>
            <Row name="Werte aus" value={watch ? module.source.replace(both, watches[watch]) : module.source} />
            <Row name={`Stufe ${module.stage}`} value={stageName(module.stage)} />
          </List>
        </Section>
      </Page>
    );
  }

  return { generateMetadata, ModulePage };
}
