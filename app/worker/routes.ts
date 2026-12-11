// Which address reads or writes what. Permission checks live in each feature function.
// BAAI_LEGACY_PAGES turns a page moved to React back to its old screen without a new release.
const legacyPages = (env: Env): { legacy_pages?: string[] } => env.BAAI_LEGACY_PAGES ?
  { legacy_pages: String(env.BAAI_LEGACY_PAGES).split(',').map((name) => name.trim()).filter(Boolean) } : {};

async function readRoute(url: URL, db: Transaction, user: Actor, now: string, demo: boolean, auth: string, employee: Employee | null | undefined, env: Env): Promise<unknown> {
  if (url.pathname === '/api/state') {
    const [state, community] = await Promise.all([readState(db, user, now), listCommunity(db, user, new URLSearchParams(), 3)]);
    // Independent reads run together: against a database across the network each one is a round trip.
    const [preferences, requests, tasks, tasksPartial, unread, availability] = await Promise.all([
      readPreferences(db, user), listRequests(db, user), listTasks(db, user), tasksArePartial(db, user), unreadCount(db, user),
      first(db, 'SELECT status,until_on,topics,note FROM help_availability WHERE team_id=? AND user_id=?', user.team_id, user.id),
    ]);
    return { ...state, preferences, requests, tasks, ...(tasksPartial ? { tasks_partial: true } : {}), unread, availability, demo, auth, employee, ...legacyPages(env), support: supportContact(env), uploads: uploadsOn(env), cm_enabled: Boolean(employee) && env.ZG_HUB_CM_ENABLED === 'true', recent_topics: community.topics.map(({ id, title, category, author_name, reply_count, last_activity_at, solution_reply_id }: Row) =>
      ({ id, title, category, author_name, reply_count, last_activity_at, solution_reply_id })) };
  }
  if (url.pathname === '/api/calendar/tasks') return listMonthTasks(db, user, url.searchParams, now);
  if (url.pathname === '/api/me/cm-stats') return myCoachStats(env, employee);
  if (url.pathname === '/api/knowledge') return listKnowledge(db, user, url.searchParams);
  if (url.pathname === '/api/trash') return listTrash(db, user, now, url.searchParams);
  if (url.pathname === '/api/trash/item') return trashState(db, user, now, url.searchParams);
  if (url.pathname === '/api/knowledge/metrics') return knowledgeMetrics(db, user);
  if (url.pathname === '/api/knowledge/contributions') return knowledgeContributions(db, user, url.searchParams, now);
  if (url.pathname === '/api/knowledge/topics') return knowledgeTopics(db, user);
  if (url.pathname === '/api/knowledge/monthly') return knowledgeMonthly(db, user, url.searchParams, now);
  const post = url.pathname.match(/^\/api\/knowledge\/([^/]+)$/);
  if (post) return readKnowledgePost(db, user, post[1]!);
  if (url.pathname === '/api/aar-rounds') return listAarRounds(db, user);
  const round = url.pathname.match(/^\/api\/aar-rounds\/([^/]+)$/);
  if (round) return readAarRound(db, user, round[1]!);
  if (url.pathname === '/api/community') return listCommunity(db, user, url.searchParams);
  const topic = url.pathname.match(/^\/api\/community\/([^/]+)$/);
  if (topic) return readCommunityTopic(db, user, topic[1]!, url.searchParams);
  if (url.pathname === '/api/learning') return readLearning(db, user);
  if (url.pathname === '/api/portfolio') return readPortfolio(db, user, url.searchParams);
  if (url.pathname === '/api/directory') return readDirectory(db, user);
  if (url.pathname === '/api/profile') return readProfile(db, user, url.searchParams);
  if (url.pathname === '/api/skills-similar') return similarDemands(db, user, url.searchParams);
  if (url.pathname === '/api/notifications') return listNotifications(db, user);
  const space = url.pathname.match(/^\/api\/topics\/([^/]+)\/([^/]+)$/);
  if (space) return readTopic(db, user, space[1]!, space[2]!);
  if (url.pathname === '/api/finder') return findPeople(db, user, url.searchParams, now);
  if (url.pathname === '/api/leaderboard') return readLeaderboard(db, user, now, url.searchParams);
  const evidence = url.pathname.match(/^\/api\/attachments\/([^/]+)\/([^/]+)$/);
  if (evidence) return readEvidence(db, user, evidence[1]!, evidence[2]!);
  if (url.pathname === '/api/learning/timeline') return learningTimeline(db, user, url.searchParams);
  if (url.pathname === '/api/settings') return readSetting(db, user);
  if (url.pathname.startsWith('/api/admin/')) return adminRead(url.pathname, db, user, now, url.searchParams, env);
  const detail = url.pathname.match(/^\/api\/(periods|proposals|skills)\/([^/]+)$/);
  if (!detail) notFound();
  return readItem(db, user, now, detail[1]!, detail[2]!);
}

async function writeRoute(path: string, db: Database, user: Actor, now: string, body: JsonBody): Promise<unknown> {
  if (path.startsWith('/api/admin/')) return adminWrite(path, db, user, now, body);
  const space = path.match(/^\/api\/topics\/([^/]+)\/([^/]+)\/(entries|comments|follow|profile)$/);
  if (space) {
    const [, topicKind, topicId, part] = space as [string, string, string, string];
    if (part === 'entries') return createEntry(db, user, now, topicKind, topicId, body);
    if (part === 'comments') return createComment(db, user, now, topicKind, topicId, body);
    if (part === 'follow') return followTopic(db, user, topicKind, topicId, body);
    if (topicKind !== 'site') notFound();
    return saveSiteProfile(db, user, now, topicId, body);
  }
  const [, , kind, id, operation, trailing] = path.split('/');
  if (trailing !== undefined || id === '' || operation === '') notFound();
  if (kind === 'trash' && operation === undefined) {
    if (id === 'delete') return deleteItem(db, user, now, body);
    if (id === 'restore') return restoreItem(db, user, now, body);
    notFound();
  }
  if (kind === 'knowledge-comments' && id) {
    if (operation === undefined) return editKnowledgeComment(db, user, now, id, body);
    if (operation === 'delete') return deleteKnowledgeComment(db, user, now, id, body);
    notFound();
  }
  if (kind === 'knowledge') {
    if (id === 'tags' && operation === 'merge') return mergeKnowledgeTags(db, user, now, body);
    if (id && operation === 'archive') return archiveKnowledgePost(db, user, now, id, body);
    if (id && operation === 'comments') return addKnowledgeComment(db, user, now, id, body);
    if (id && (operation === 'like' || operation === 'bookmark' || operation === 'applied')) {
      return setKnowledgeReaction(db, user, now, id, operation, body);
    }
    if (id && operation === 'flag') return setKnowledgeFlag(db, user, now, id, body);
    if (id && operation === 'applied-note') return setKnowledgeAppliedNote(db, user, now, id, body);
    if (operation === undefined) return saveKnowledgePost(db, user, now, id, body);
    notFound();
  }
  if (kind === 'aar-rounds') {
    if (id === undefined) return createAarRound(db, user, now, body);
    if (operation === undefined) return saveAarRound(db, user, now, id, body);
    if (operation === 'cards') return createAarCard(db, user, now, id, body);
    notFound();
  }
  if (kind === 'aar-cards' && id && operation === undefined) return saveAarCard(db, user, now, id, body);
  if (kind === 'learning' && operation === undefined) return saveLearning(db, user, now, id, body);
  if (kind === 'entries' && id && operation === undefined) return saveEntry(db, user, now, id, body);
  if (kind === 'comments' && id) return writeComment(db, user, now, id, operation, body);
  if (kind === 'notifications' && id && operation === undefined) return writeNotifications(db, user, now, id, body);
  if (kind === 'help-requests') {
    if (id === undefined) return createRequest(db, user, now, body);
    if (operation === 'move') return moveRequest(db, user, now, id, body);
    notFound();
  }
  if (kind === 'help-availability' && id === undefined) return saveAvailability(db, user, now, body);
  if (kind === 'score-rules' && id === undefined) return saveScoreRules(db, user, now, body);
  if (kind === 'achievement-rules' && id === undefined) return saveAchievementRules(db, user, now, body);
  if (kind === 'achievement-equip' && id === undefined) return equipAchievement(db, user, now, body);
  if (kind === 'preferences' && id === undefined) return savePreference(db, user, now, body);
  if (kind === 'team-settings' && id === undefined) return saveTeamSetting(db, user, now, body);
  if (kind === 'period-shift' && id === undefined) return shiftDeadlines(db, user, now, body);
  if (kind === 'attachments' && id && operation) return saveEvidence(db, user, now, id, operation, body);
  if (kind === 'profile' && id === undefined) return saveProfile(db, user, now, body);
  if (kind === 'portfolio') {
    if (id === undefined) return savePortfolio(db, user, now, body);
    if (id === 'reset' && operation === undefined) return resetDecoration(db, user, now, body);
    notFound();
  }
  if (kind === 'portfolio-cards') {
    if (operation === undefined) return saveCard(db, user, now, id, body);
    if (id && operation === 'delete') return deleteCard(db, user, now, id);
    notFound();
  }
  if (kind === 'community') {
    if (!id) return saveCommunityTopic(db, user, now, body);
    return writeCommunityTopic(db, user, now, id, operation, body);
  }
  if (kind === 'periods' && id && operation === 'update') return saveUpdate(db, user, now, id, body);
  if (kind === 'proposals' && operation === undefined) return saveProposal(db, user, now, id, body);
  if (kind === 'skills' && id && operation === 'assessment') return saveAssessment(db, user, now, id, body);
  if (kind === 'skills' && id && operation === 'confirm') return confirmDemand(db, user, now, id, body);
  if (kind === 'skills' && operation === undefined) return saveDemand(db, user, now, id, body);
  if (kind !== 'settings') notFound();
  if (id === 'sites') return saveSite(db, user, operation, body);
  if (!isManager(user)) forbidden();
  if (id === 'members' && operation === undefined) {
    if (user.role !== 'admin') forbidden();
    return saveMember(db, user, now, body);
  }
  if (id === 'assignments' && operation === undefined) return assignSite(db, user, body);
  if (id === 'periods') return savePeriod(db, user, operation, body);
  notFound();
}
