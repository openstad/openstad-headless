import area from './area';
import areas from './areas';
import choiceGuideResultCount from './choiceGuideResultCount';
import choiceGuideResults from './choiceGuideResults';
import choicesguide from './choicesguide';
import comments from './comments';
import commentsByProject from './commentsByProject';
import datalayer from './datalayer';
import enqueteResultCount from './enqueteResultCount';
import fetchx, { fetchWithStatus } from './fetch';
import follows from './follows';
import links from './links';
import markers from './markers';
import notificationPreferences from './notification-preferences';
import projectVotedUsersCount from './projectVotedUsersCount';
import resource from './resource';
import resourceMarkers from './resource-markers';
import resourceStreets from './resource-streets';
import resources from './resources';
import statuses from './statuses';
import submissions from './submissions';
import tags from './tags';
import user from './user';
import userActivity from './user-activity';
import userVote from './user-vote';
import widget from './widget';
import widgets from './widgets';

const windowGlobal = typeof window !== 'undefined' ? window : {};

windowGlobal.OpenStadAPIs = windowGlobal.OpenStadAPIs || {};

export default function singelton(props = { config: {} }) {
  const apiUrl = props.apiUrl || props.api?.url || null;
  const key = `${apiUrl}|${props.projectId || 0}`;
  windowGlobal.OpenStadAPIs[key] =
    windowGlobal.OpenStadAPIs[key] || new API(props);
  return windowGlobal.OpenStadAPIs[key];
}

export function getApiFetchMethodNames() {
  const apiInstance = new API({ logMethods: true });
  const apiFetchMethodNames = [];

  for (const key of Object.keys(apiInstance)) {
    const value = apiInstance[key];
    if (value && typeof value === 'object' && 'fetch' in value) {
      apiFetchMethodNames.push(key);
    }
  }

  return apiFetchMethodNames;
}

function API(props = {}) {
  let self = this;

  self.apiUrl = props.apiUrl || props.api?.url || null;
  self.projectId = props.projectId || 0;

  self.fetch = fetchx.bind(self);
  self.fetchWithStatus = fetchWithStatus.bind(self);

  self.choiceGuideResults = {
    fetch: choiceGuideResults.fetch.bind(self),
  };

  self.choiceGuideResultCount = {
    fetch: choiceGuideResultCount.fetch.bind(self),
  };

  self.enqueteResultCount = {
    fetch: enqueteResultCount.fetch.bind(self),
  };

  self.projectVotedUsersCount = {
    fetch: projectVotedUsersCount.fetch.bind(self),
  };

  self.comments = {
    fetch: comments.fetch.bind(self),
    create: comments.create.bind(self),
    update: comments.update.bind(self),
    delete: comments.delete.bind(self),
    submitLike: comments.submitLike.bind(self),
    submitDislike: comments.submitDislike.bind(self),
  };

  self.commentsByProject = {
    fetch: commentsByProject.fetch.bind(self),
  };

  self.resource = {
    fetch: resource.fetch.bind(self),
    update: resource.update.bind(self),
    delete: resource.delete.bind(self),
    submitLike: resource.submitLike.bind(self),
  };

  self.resources = {
    fetch: resources.fetch.bind(self),
    delete: resources.delete.bind(self),
    create: resources.create.bind(self),
    submitLike: resources.submitLike.bind(self),
  };

  self.resourceMarkers = {
    fetch: resourceMarkers.fetch.bind(self),
  };

  self.resourceStreets = {
    fetch: resourceStreets.fetch.bind(self),
  };

  self.choicesguide = {
    fetch: choicesguide.fetch.bind(self),
    create: choicesguide.create.bind(self),
  };

  self.submissions = {
    fetch: submissions.fetch.bind(self),
    create: submissions.create.bind(self),
  };

  self.statuses = {
    fetch: statuses.fetch.bind(self),
  };

  self.tags = {
    fetch: tags.fetch.bind(self),
    create: tags.create.bind(self),
    update: tags.update.bind(self),
    delete: tags.delete.bind(self),
  };

  self.area = {
    fetch: area.fetch.bind(self),
  };

  self.datalayer = {
    fetch: datalayer.fetch.bind(self),
  };

  self.markers = {
    fetch: markers.fetch.bind(self),
  };

  self.widget = {
    fetch: widget.fetch.bind(self),
  };

  self.widgets = {
    fetch: widgets.fetch.bind(self),
  };

  self.areas = {
    fetch: areas.fetch.bind(self),
  };

  self.user = {
    fetch: user.fetch.bind(self),
    fetchMe: user.fetchMe.bind(self),
    connectUser: user.connectUser.bind(self),
    exchangeLogin: user.exchangeLogin.bind(self),
    loginWithUniqueCode: user.loginWithUniqueCode.bind(self),
    completeFields: user.completeFields.bind(self),
    update: user.update.bind(self),
    logout: user.logout.bind(self),
  };

  self.userVote = {
    fetch: userVote.fetch.bind(self),
    submitVote: userVote.submitVote.bind(self),
  };

  self.links = {
    fetchOptions: links.fetchOptions.bind(self),
    fetchItems: links.fetchItems.bind(self),
    fetchSelection: links.fetchSelection.bind(self),
    fetchLinks: links.fetchLinks.bind(self),
    fetchContactStatus: links.fetchContactStatus.bind(self),
    sendContact: links.sendContact.bind(self),
  };

  self.userActivity = {
    fetch: userActivity.fetch.bind(self),
  };

  self.follows = {
    fetch: follows.fetch.bind(self),
    create: follows.create.bind(self),
    delete: follows.delete.bind(self),
  };

  self.notificationPreferences = {
    fetch: notificationPreferences.fetch.bind(self),
  };

  if (props.logMethods) {
    return self;
  }
}
