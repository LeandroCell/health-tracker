import { baseRows } from "../../ernaehrung/grundlage";

export const dynamic = "force-static";

/** Die frei verfügbare Liste für die Suche beim Tippen. Sie läuft auf dem Gerät: Was jemand tippt, verlässt es dafür nicht. */
export const GET = () => Response.json(baseRows);
