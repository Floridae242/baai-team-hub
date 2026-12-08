// The portfolio is drawn by React (web/portfolio); the old screen is portfolio.js.
// Asked before leaving the editor or closing the tab.
const portfolioUnsaved = () => Boolean(portfolioDraft?.dirty || reactPages?.portfolioUnsaved?.());

const loadPortfolio = (params, sequence) => loadReactSection({
  name: 'portfolio', label: 'พอร์ต', url: portfolioUrl(params.get('member')), element: 'portfolio', sequence, holderId: 'react-portfolio',
  legacy: (data) => portfolioView(data, params), loading: 'กำลังโหลดพอร์ต…',
  taken: (data) => { portfolioData = data; },
  mount: (element, data, onError) => reactPages.mountPortfolio(element, {
    data, query: params.toString(),
    shell: { userId: state.user.id, userRole: state.user.role, uploads: Boolean(state.uploads), roleLabel: (role) => labels.role[role],
      typeLabel: knowledgeTypeLabel },
    leave: (message) => {
      history.replaceState(null, '', link('learning'));
      render(true);
      if (message) showNotice(message);
    },
    reload: () => render(),
    request: (url, body) => request(url, body),
  }, onError),
});
