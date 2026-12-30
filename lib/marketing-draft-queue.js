const crypto = require('node:crypto');
const {CANDIDATES}=require('./marketing-article-candidates');
const COLLECTION = 'osMarketingDraftQueues';
const TOPICS = Object.freeze({
  'water-mitigation': ['Water damage mitigation','water extraction, moisture documentation and drying coordination'],
  'fire-mitigation': ['Fire and smoke mitigation','smoke-related cleanup evaluation and documented mitigation'],
  'property-readiness': ['Property mitigation readiness','emergency contact planning and a documented response process']
});
const AUDIENCES = Object.freeze({
  'plumbing-referral': 'plumbing and drain-service referral partners',
  'property-management': 'property managers',
  'commercial-property': 'commercial property owners',
  'homeowners': 'homeowners'
});
const CHANNELS = Object.freeze({email:'Email introduction',social:'Social copy',blog:'SEO article brief',landing:'Landing-page brief',ad:'Ad-copy concept'});
const SITE = 'https://www.brothersrestoration.org/';
const LIMITS = { drafts: 100, events: 500 };
function failure(statusCode, message) { return Object.assign(new Error(message), {statusCode}); }
function cleanKey(value, allowed, label) {
  if (typeof value !== 'string' || !Object.hasOwn(allowed, value)) throw failure(400, `Select a supported ${label}.`);
  return value;
}
function emptyQueue() { return { schemaVersion: 1, revision: 0, drafts: [], suppressions: [], events: [] }; }
function queueDocId(companyId, uid) {
  if (!String(companyId||'').trim() || !String(uid||'').trim()) throw failure(403,'Owner tenant context is required.');
  return crypto.createHash('sha256').update(JSON.stringify([companyId,uid])).digest('hex');
}
function selectInput(command) {
  return { topic: cleanKey(command.topic,TOPICS,'topic'), audience: cleanKey(command.audience,AUDIENCES,'audience'), channel: cleanKey(command.channel,CHANNELS,'channel') };
}
function generateDraft(input) {
  const [topic,scope] = TOPICS[input.topic];
  const audience = AUDIENCES[input.audience];
  const source = SITE;
  const title = `${topic} for ${audience}`;
  const base = `Brothers Restoration Services focuses on civilian property mitigation in western Massachusetts and upstate New York, including ${scope}.`;
  const contact = `Learn more at ${SITE} or request a scope discussion. Availability, services and coverage must be confirmed for each job.`;
  const body = {
    email: `Subject: ${topic} | local relationship inquiry\n\nHello,\n${base}\nWe are interested in discussing practical coordination with ${audience}, without assumptions about referrals or commitments. ${contact}\n\nDavid Mendelsohn\nBrothers Restoration Services`,
    social: `${topic}: a clear response process can help property teams identify the next appropriate step. ${base} ${contact}`,
    blog: `Working title: ${title}\nSearch intent: understand appropriate first steps and when to contact a qualified mitigation professional.\nOutline: define the loss context; document safe observations; distinguish mitigation from specialist work; coordinate access and follow-up; explain documentation and next steps.\nSource to verify before publication: ${source}\nEditorial hold: add current primary safety sources and unique practical examples; no unsourced safety or insurance guarantees.`,
    landing: `Headline: ${topic}\nAudience: ${audience}\nMessage: ${base}\nCTA: request a scope discussion\n${contact}\nReview: confirm actual service availability and privacy notice; no invented testimonials, prices or guarantees.`,
    ad: `Draft headline: ${topic}\nDraft description: ${base} ${contact}\nReview only: no ad account, budget, targeting or ad placement configured.`
  }[input.channel];
  return {title, body, source, generationMode:'template-only', modelInvoked:false, externalSendAllowed:false};
}
function normalizeState(existing) {
  if (!existing) return emptyQueue();
  if (existing.schemaVersion !== 1 || !Number.isSafeInteger(existing.revision) || existing.revision < 0 || !Array.isArray(existing.drafts) || !Array.isArray(existing.suppressions) || !Array.isArray(existing.events)) throw failure(503,'Queue data requires manual review.');
  return structuredClone(existing);
}
function applyCommand(existing,command,actorUid,now=new Date().toISOString()) {
  const q = normalizeState(existing);
  if (!command || typeof command !== 'object' || Array.isArray(command) || !actorUid) throw failure(400,'A valid internal queue command is required.');
  const action = command.action;
  const allowed = {create:['action','expectedRevision','topic','audience','channel'],importArticle:['action','expectedRevision','candidateId'],review:['action','expectedRevision','id'],approve:['action','expectedRevision','id','acknowledged'],reject:['action','expectedRevision','id'],suppress:['action','expectedRevision','audience']};
  if (typeof action !== 'string' || !Object.hasOwn(allowed,action) || Object.keys(command).some(k=>!allowed[action].includes(k))) throw failure(400,'Unsupported command or unexpected data. No recipient details are accepted.');
  if (!Number.isSafeInteger(command.expectedRevision) || command.expectedRevision < 0) throw failure(400,'A current queue revision is required.');
  let record = null, event = null;
  if (action === 'create' || action === 'importArticle') {
    const candidate=action==='importArticle'?CANDIDATES[cleanKey(command.candidateId,CANDIDATES,'article candidate')]:null;
    const input=candidate?{topic:candidate.topic,audience:candidate.audience,channel:candidate.channel,candidateId:candidate.id}:selectInput(command);
    if (q.suppressions.includes(input.audience)) throw failure(409,'This audience is suppressed. No draft created.');
    const id = crypto.createHash('sha256').update(JSON.stringify(input)).digest('hex').slice(0,32);
    const duplicate = q.drafts.find(d=>d.id===id);
    if (duplicate) return {queue:q,record:duplicate,changed:false,duplicate:true};
    if (command.expectedRevision !== q.revision) throw failure(409,'Queue changed. Refresh before retrying.');
    if (q.drafts.length >= LIMITS.drafts) throw failure(409,'Queue is full; owner archival review required.');
    record = {id,...input,...(candidate?{title:candidate.title,body:candidate.body+' '+candidate.source,source:candidate.source,provenance:candidate.provenance,generationMode:candidate.generationMode,modelInvoked:false,externalSendAllowed:false}:generateDraft(input)),status:'draft',createdAt:now,updatedAt:now,actorUid};
    q.drafts.unshift(record); event=candidate?{action,id,candidateId:candidate.id,source:candidate.source}: {action,id};
  } else {
    if (command.expectedRevision !== q.revision) throw failure(409,'Queue changed. Refresh before retrying.');
    if (action === 'suppress') {
      const audience = cleanKey(command.audience,AUDIENCES,'audience');
      if (q.suppressions.includes(audience)) return {queue:q,changed:false,duplicate:true};
      q.suppressions.push(audience);
      for (const d of q.drafts) if (d.audience===audience && d.status!=='suppressed') {d.status='suppressed';d.updatedAt=now;}
      event={action,audience};
    } else {
      if (typeof command.id !== 'string' || !/^[a-f0-9]{32}$/.test(command.id)) throw failure(400,'Invalid draft ID.');
      record = q.drafts.find(d=>d.id===command.id);
      if (!record) throw failure(404,'Draft not found.');
      if (q.suppressions.includes(record.audience) || record.status==='suppressed') throw failure(409,'This audience is suppressed.');
      const next = {review:'review_requested',approve:'approved_internal',reject:'rejected'}[action];
      if (action==='approve' && command.acknowledged!==true) throw failure(400,'Explicit internal review acknowledgement is required.');
      if (record.status===next) return {queue:q,record,changed:false,duplicate:true};
      const permitted = action==='review' ? record.status==='draft' : record.status==='review_requested';
      if (!permitted) throw failure(409,'Invalid status transition.');
      record.status=next; record.updatedAt=now; record.reviewedByUid=actorUid;
      event={action,id:record.id,status:next};
    }
  }
  if (q.events.length>=LIMITS.events) throw failure(409,'Audit history is full; archival review required.');
  q.revision += 1;
  q.events.push({...event,revision:q.revision,actorUid,at:now});
  return {queue:q,record,changed:true,duplicate:false};
}
async function readQueue(db,scope) {
  const ref=db.collection(COLLECTION).doc(queueDocId(scope.companyId,scope.uid));
  const snap=await ref.get();return normalizeState(snap.exists?snap.data():null);
}
async function executeCommand(db,scope,command) {
  const ref=db.collection(COLLECTION).doc(queueDocId(scope.companyId,scope.uid));
  return db.runTransaction(async tx=>{const snap=await tx.get(ref);const result=applyCommand(snap.exists?snap.data():null,command,scope.uid);if(result.changed)tx.set(ref,result.queue);return result;});
}
function publicQueue(queue) {return { revision:queue.revision,drafts:queue.drafts.map(({actorUid,reviewedByUid,...draft})=>draft),suppressions:queue.suppressions,events:queue.events.map(({actorUid,...event})=>event), options:{topics:Object.fromEntries(Object.entries(TOPICS).map(([k,v])=>[k,v[0]])),audiences:AUDIENCES,channels:CHANNELS,articleCandidates:Object.values(CANDIDATES)},mode:'template-and-curated-public-only',externalSendAllowed:false };}
module.exports={COLLECTION,emptyQueue,queueDocId,generateDraft,applyCommand,readQueue,executeCommand,publicQueue};
