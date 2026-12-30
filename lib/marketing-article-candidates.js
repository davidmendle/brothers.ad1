// Immutable public-only selection set. Ranking was performed locally, not by a generative provider.
const SOURCE_ROOT='https://www.brothersrestoration.org/blog/';
const rows=[
 ['appliance-leak','Appliance leaks: what to document','water-mitigation','homeowners','restoration-after-appliance-leaks-dishwashers-ice-makers-and-washing-machines','A leaking dishwasher can send water under cabinets and flooring long after the visible puddle is gone. Learn what to document and when to request a moisture assessment.'],
 ['commercial-water','Commercial water loss and continuity','water-mitigation','property-management','commercial-water-losses-reducing-downtime-while-protecting-the-building','Water loss in an occupied commercial building is an operations problem as well as a drying problem. Our guide separates occupant safety, affected areas, documentation and return-to-use decisions.'],
 ['soot-surfaces','Soot on walls and ceilings','fire-mitigation','homeowners','soot-on-walls-and-ceilings-why-cleaning-method-matters','Soot may travel beyond the visible burn area. Document affected surfaces and avoid wiping residue before an appropriate professional assessment.'],
 ['winter-roof','Winter roof access and handoff','property-readiness','property-management','snow-loads-unfinished-roof-repairs','Heavy snow and changing weather can make access unsafe near an unfinished roof. Coordinate inspection and handoff with the appropriate building professional.'],
 ['loss-documentation','Loss documentation and coverage','property-readiness','commercial-property','why-an-iicrc-certified-firm-matters-for-insurance-claims','A clear record of the loss is useful to owners, property managers and insurers. Ask how the contractor records conditions, scope, photos and drying progress; coverage remains policy-specific.']
];
const CANDIDATES=Object.freeze(Object.fromEntries(rows.map(([id,title,topic,audience,slug,body])=>{
 if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new Error('Invalid fixed public article slug');
 const source=SOURCE_ROOT+slug;
 const parsed=new URL(source);
 if(parsed.protocol!=='https:' || parsed.hostname!=='www.brothersrestoration.org' || parsed.pathname!=='/blog/'+slug || parsed.search || parsed.hash || parsed.username || parsed.password) throw new Error('Invalid fixed public article source');
 return [id,Object.freeze({id,title,topic,audience,channel:'social',source,body,provenance:'Assistant-authored copy; public-only local MiniLM/BGE and TF-IDF destination ranking (2026-12-29). No generative model invoked.',generationMode:'curated-public-article',modelInvoked:false,externalSendAllowed:false})];
})));
module.exports={CANDIDATES};
