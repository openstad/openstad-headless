# Follow widget

A button to follow a project, a resource or a tag. Followers get an e-mail
about new resources, new comments and status changes, depending on the
notification settings they chose in the account widget.

Config:

- `targetType`: `'project'`, `'resource'` (default) or `'tag'`
- `tagId`: the tag to follow when `targetType` is `'tag'`
- `resourceId`: optional; by default read from `?openstadResourceId=` in the page url
- `followLabel`, `followingLabel`, `description`, `loginText`

# Design tokens

--osc-follow-gap
