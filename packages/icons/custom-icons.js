// Hand-drawn icons that extend the Lucide set; build.js merges them with lucide.json.
// Same rules as Lucide: 24x24 grid, 2px round stroke, no fill, about 1px clear of the edges.

// Full robot head, and a smaller one bottom-left that leaves room for a badge top-right.
const head = '<rect width="16" height="12" x="4" y="9" rx="3"/><path d="M12 9V6"/><circle cx="12" cy="4.5" r="1.5"/>';
const ears = '<path d="M2 14v2"/><path d="M22 14v2"/>';
const eyes = '<circle cx="9" cy="14" r="1"/><circle cx="15" cy="14" r="1"/>';
const small = '<rect width="14" height="10" x="2" y="11" rx="3"/><path d="M9 11V8.5"/><circle cx="9" cy="7" r="1.5"/><path d="M6.5 15.5h.01"/><path d="M11.5 15.5h.01"/>';

const bot = (name, svg, tags) => ({ name, svg, categories: ['bots'], tags: tags.split(', '), aliases: [] });

export const categories = { bots: 'Bots', whiteboards: 'Whiteboards' };

// Lucide icons that also belong in a custom category.
export const members = { bots: ['bot', 'bot-check', 'bot-message-square', 'bot-minus', 'bot-off', 'bot-plus', 'bot-x', 'robot-arm', 'robot-vacuum'], whiteboards: ['sticky-note', 'mouse-pointer-2', 'pencil', 'shapes', 'frame', 'waypoints'] };

export const icons = [
  bot('robot', head + ears + eyes + '<path d="M10 18h4"/>', 'bot, machine, automation, android, ai'),
  { name: 'board-sticky-note', svg: '<rect width="16" height="16" x="4" y="4" rx="1"/><path d="M14 4v6h6"/><path d="M8 14h5"/><path d="M8 17h3"/>', categories: ['whiteboards'], tags: ['whiteboard', 'sticky note', 'canvas', 'idea', 'annotation', 'note'], aliases: [] },
  { name: 'board-card', svg: '<rect width="16" height="16" x="4" y="4" rx="2"/><path d="M8 9h8"/><path d="M8 13h5"/><path d="M8 16h3"/>', categories: ['whiteboards'], tags: ['whiteboard', 'card', 'text', 'canvas', 'content'], aliases: [] },
  { name: 'board-connector', svg: '<rect width="6" height="6" x="2" y="9" rx="1"/><rect width="6" height="6" x="16" y="9" rx="1"/><path d="M8 12h8"/><path d="m13 9 3 3-3 3"/>', categories: ['whiteboards'], tags: ['whiteboard', 'connector', 'arrow', 'flow', 'link', 'diagram'], aliases: [] },
  { name: 'board-section', svg: '<rect width="18" height="16" x="3" y="4" rx="2"/><path d="M3 9h18"/><path d="M8 9v11"/>', categories: ['whiteboards'], tags: ['whiteboard', 'section', 'frame', 'column', 'canvas', 'layout'], aliases: [] },
  { name: 'board-agents', svg: '<circle cx="7" cy="8" r="3"/><circle cx="17" cy="8" r="3"/><path d="M2 19a5 5 0 0 1 10 0"/><path d="M12 19a5 5 0 0 1 10 0"/><path d="M12 5V3"/><path d="M11 3h2"/>', categories: ['whiteboards'], tags: ['shared board', 'agents', 'team', 'collaboration', '多人', 'whiteboard'], aliases: [] },
  { name: 'board-presence', svg: '<rect width="18" height="14" x="3" y="5" rx="2"/><circle cx="9" cy="11" r="2"/><path d="M5.5 16a3.5 3.5 0 0 1 7 0"/><path d="M15 10h3"/><path d="M15 13h3"/>', categories: ['whiteboards'], tags: ['shared board', 'agent presence', 'collaboration', 'participant', 'team'], aliases: [] },
  { name: 'board-activity', svg: '<rect width="18" height="14" x="3" y="5" rx="2"/><path d="M6 14h3l2-5 3 7 2-4h2"/>', categories: ['whiteboards'], tags: ['shared board', 'agent activity', 'live', 'collaboration', 'updates', 'team'], aliases: [] },
  { name: 'agent-whiteboard', svg: '<rect width="13" height="11" x="9" y="3" rx="1"/><path d="M12 7h7"/><path d="M12 10h4"/><path d="M15.5 14v2"/><path d="M12 16h7"/><path d="M5 8v3"/><circle cx="5" cy="5" r="2"/><path d="M2 20a3 3 0 0 1 6 0"/><path d="M5 14v2"/>', categories: ['whiteboards'], tags: ['agent', 'bot', 'whiteboard', 'shared canvas', 'collaboration', 'assistant'], aliases: [] },
  bot('robot-happy', head + ears + eyes + '<path d="M9.5 17a3 3 0 0 0 5 0"/>', 'bot, smile, friendly, success, emotion'),
  bot('robot-sad', head + ears + eyes + '<path d="M9.5 18.5a3 3 0 0 1 5 0"/>', 'bot, frown, error, failed, emotion'),
  bot('robot-sleep', head + ears + '<path d="M8 14h2"/><path d="M14 14h2"/><path d="M11 18h2"/><path d="M16 2h4l-4 4h4"/>', 'bot, idle, paused, inactive, zzz, standby'),
  bot('robot-off', head + eyes + '<path d="M10 18h4"/><path d="m2 2 20 20"/>', 'bot, disabled, offline, blocked, no bots'),
  bot('robot-plus', small + '<path d="M19 3v6"/><path d="M16 6h6"/>', 'bot, add, new, create'),
  bot('robot-check', small + '<path d="m16 6 2 2 4-4"/>', 'bot, verified, approved, human check, done'),
  bot('robot-x', small + '<path d="m17 3 4 4"/><path d="m21 3-4 4"/>', 'bot, remove, reject, ban, delete'),
  bot('robot-message', small + '<path d="M16 9.5V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v1.5a2 2 0 0 1-2 2h-2z"/>', 'bot, reply, notification, chat, assistant'),
  bot('robot-code', small + '<path d="m17.5 3.5-1.5 2.5 1.5 2.5"/><path d="m20.5 3.5 1.5 2.5-1.5 2.5"/>', 'bot, script, automation, developer, api'),
  bot('robot-sparkles', small + '<path d="M19 2c.4 2 1.5 3.1 3.5 3.5-2 .4-3.1 1.5-3.5 3.5-.4-2-1.5-3.1-3.5-3.5 2-.4 3.1-1.5 3.5-3.5z"/>', 'bot, ai, agent, magic, assistant, llm'),
  bot('robot-charging', small + '<path d="m20 2-2.5 3.5h4L19 9"/>', 'bot, battery, power, energy, charge'),
  bot('robot-heart', small + '<path d="M16 5a1.5 1.5 0 0 1 3 0 1.5 1.5 0 0 1 3 0c0 2-3 4-3 4s-3-2-3-4z"/>', 'bot, favorite, like, friendly, love'),
  bot('robot-scan', '<path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><rect width="10" height="7" x="7" y="10" rx="2"/><path d="M12 10V7.5"/><path d="M10 13.5h.01"/><path d="M14 13.5h.01"/>', 'bot, detect, detection, captcha, verify, inspect'),
  bot('robot-shield', '<path d="M20 13c0 5-3.5 7.5-7.7 9a1 1 0 0 1-.7 0C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.2-2.7a1.2 1.2 0 0 1 1.6 0C14.5 3.8 17 5 19 5a1 1 0 0 1 1 1z"/><path d="M9.5 11h.01"/><path d="M14.5 11h.01"/><path d="M10.5 15h3"/>', 'bot, protection, security, firewall, guard, bot management'),
  bot('robots', '<rect width="12" height="10" x="2" y="11" rx="3"/><path d="M8 11V9"/><circle cx="8" cy="7.5" r="1.5"/><path d="M6 15.5h.01"/><path d="M10 15.5h.01"/><path d="M16 18h3a3 3 0 0 0 3-3v-4a3 3 0 0 0-3-3h-5a3 3 0 0 0-2.8 2"/><path d="M16.5 8V5.5"/><circle cx="16.5" cy="4" r="1.5"/>', 'bots, multi-agent, swarm, team, fleet, group'),
  bot('humanoid', '<rect width="8" height="6" x="8" y="2" rx="2"/><path d="M10.5 5h.01"/><path d="M13.5 5h.01"/><path d="M12 8v2"/><rect width="12" height="7" x="6" y="10" rx="2"/><path d="M10 13.5h4"/><path d="M6 12H4a1 1 0 0 0-1 1v3"/><path d="M18 12h2a1 1 0 0 1 1 1v3"/><path d="M9 17v5"/><path d="M15 17v5"/>', 'robot, android, body, mech, automaton'),
  bot('rover', '<rect width="16" height="5" x="4" y="10" rx="1"/><path d="M6 15v2"/><path d="M12 15v2"/><path d="M18 15v2"/><circle cx="6" cy="19" r="2"/><circle cx="12" cy="19" r="2"/><circle cx="18" cy="19" r="2"/><path d="M8 10V6"/><rect width="6" height="3" x="7" y="3" rx="1"/>', 'robot, mars, explorer, vehicle, space, drone'),
  bot('crawler', '<rect width="8" height="8" x="8" y="9" rx="3"/><path d="M10.5 12.5h.01"/><path d="M13.5 12.5h.01"/><path d="M8 11H6L3 8"/><path d="M8 15H6l-3 3"/><path d="M16 11h2l3-3"/><path d="M16 15h2l3 3"/><path d="m10 9-1.5-3"/><path d="m14 9 1.5-3"/>', 'spider, scraper, web crawler, indexer, search bot'),
  bot('chatbot', '<path d="M3 9a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H8l-5 4z"/><path d="M12 7V4"/><circle cx="12" cy="3" r="1"/><circle cx="9" cy="12.5" r="1"/><circle cx="15" cy="12.5" r="1"/>', 'bot, chat, assistant, support, conversation, message'),
];
