# Follow widget

A button to follow a resource (idea) or a tag (theme). Following a whole
project is not possible. Followers get an e-mail about new comments and status
changes (resource) or new resources (tag), depending on the notification
settings they chose in the account widget. After 5 follow mails on a day the
rest is bundled into one mail per 2 hours.

Config:

- `targetType`: `'resource'` (default) or `'tag'`
- `tagId`: the tag to follow when `targetType` is `'tag'`
- `resourceId`: optional; by default read from `?openstadResourceId=` in the page url
- `followLabel`, `followingLabel`, `description`, `loginText`

# Design tokens

--osc-follow-gap
