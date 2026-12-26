import { Sheet } from './ui'

/** The sources of the map. A file of its own, because the flat map shows it too and must not load three.js. */
export function About() {
  return <Sheet title="About the map"><p>This is the real Mumbai, from Colaba to Virar, Asangaon and Panvel: the stations, tracks, roads, lanes, buildings and bus routes come from open maps. The trains, buses and people move by a model, not by live data.</p>
    <ul className="mem"><li>Map data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>, under the Open Database License.</li><li>More building outlines: <a href="https://github.com/microsoft/GlobalMLBuildingFootprints" target="_blank" rel="noreferrer">Microsoft Global ML Building Footprints</a> and <a href="https://sites.research.google/open-buildings/" target="_blank" rel="noreferrer">Google Open Buildings</a>, under the Open Database License.</li><li>Shops and offices: <a href="https://overturemaps.org" target="_blank" rel="noreferrer">Overture Maps Foundation</a>.</li><li>Where the map does not say how tall a house is, its height was measured from above in 2023 (Google Open Buildings 2.5D), or it is estimated.</li></ul></Sheet>
}
