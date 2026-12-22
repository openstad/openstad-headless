# Roles and permissions

What an admin and an editor can do in the admin panel, and where the api-server enforces the same rule. The admin panel only hides menu items and blocks pages; the API is the real boundary, so every admin-only feature must also be refused by the API.

## Roles

Roles are hierarchical: `superuser` > `admin` > `editor` > `moderator` > `member` > `anonymous` > `all`. A higher role can do everything a lower role can.

| Role      | How you get it                                                                                         |
| --------- | ------------------------------------------------------------------------------------------------------ |
| superuser | `admin` on project 1 (the admin project). Has every right on every project.                            |
| admin     | `admin` on a project ("Administrator" in the user screen).                                             |
| editor    | `editor` on a project.                                                                                 |
| moderator | Exists in the API, but cannot be selected in the admin panel.                                          |
| member    | A normal user. Can log in to the admin panel but only sees the project list, and cannot open projects. |

"Admin" in the tables below means `admin` or higher (`hasRole(user, 'admin')`).

### Which role is used

- **Admin panel:** menu items and page access use the role on **project 1** (`session.user`). Opening a project additionally requires at least `editor` on that project (`apps/admin-server/src/lib/page-access.ts`).
- **API:** uses the role on the **project of the request**. A user without an account on that project is anonymous there.

So a user who is editor on project 1 but admin on project 5 sees the editor menu on project 5, while the API gives them admin rights there. The admin panel is then stricter than the API, never the other way around.

## Global pages

| Page                                 | Admin panel | API                                                                                                                                                         |
| ------------------------------------ | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Projects overview                    | member      | `Project` list: member                                                                                                                                      |
| New project (`/projects/create`)     | admin       | `Project` create: admin                                                                                                                                     |
| Users (`/users`)                     | superuser   | `User` create, update, delete: admin or the user themself. List: moderator, because editor pages (votes, submissions, choice guide results) show user names |
| Problems (`/issues`)                 | superuser   | `GET /project/issues`: admin                                                                                                                                |
| Settings / global tags (`/settings`) | superuser   | Tags of project 0: create, update, delete need admin                                                                                                        |

## Project pages

Every project page needs at least `editor` on the project; other users are redirected to `/projects`.

### Settings

| Page                                                   | Admin panel | API                                                                                                                                       |
| ------------------------------------------------------ | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| General (name, url, end date, end project, basic auth) | admin       | `name`, `url`: admin. `config.project.endDate`, `projectToggle`, `lastUrl`, `projectHasEnded`, `config.basicAuth`: dropped for non-admins |
| Archive project                                        | admin       | `Project` delete: admin                                                                                                                   |
| Voting                                                 | editor      | `config.votes`: editor                                                                                                                    |
| Comments                                               | editor      | `config.comments`: editor                                                                                                                 |
| Users / archiving                                      | admin       | `config.users`, `config.anonymize`: dropped for non-admins. Anonymize all users: admin                                                    |
| E-mail notifications                                   | admin       | `emailConfig`: admin                                                                                                                      |
| Resource                                               | editor      | `config.resources`: editor                                                                                                                |
| Map                                                    | editor      | `config.map`: editor                                                                                                                      |
| Allowed domains                                        | admin       | `config.allowedDomains`: dropped for non-admins                                                                                           |
| Design                                                 | admin       | `config.project.cssUrl`, `cssCustom`: dropped for non-admins                                                                              |
| Tags                                                   | editor      | `config` tag settings: editor                                                                                                             |
| TLS certificate (if enabled)                           | editor      | `config.certificates`: editor. `uniqueId`, `tlsSecretName`, `tlsExtraDomains`: superuser                                                  |
| Data scope                                             | admin       | `config.dataScope`: dropped for non-admins                                                                                                |
| API tokens                                             | admin       | `ApiToken`: admin                                                                                                                         |

"Dropped" means the API ignores the field without an error, so a save with other fields still works.

### Authentication

| Page                      | Admin panel | API                                                                                                                                                           |
| ------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Settings                  | editor      | `config.auth.provider.*.authTypes`, `config`: editor. `defaultRoleId`, `clientId`, `clientSecret`: dropped for non-admins (client id and secret for everyone) |
| Two-factor authentication | admin       | `twoFactorRoles`, `config.twoFactor`, `config.configureTwoFactor`: dropped for non-admins                                                                     |
| Required fields           | editor      | `requiredUserFields`, `requiredUserFieldsLabels`: editor                                                                                                      |
| Login pages               | editor      | `config.auth.provider.*.config`: editor                                                                                                                       |
| Access codes              | editor      | editor                                                                                                                                                        |

### Content

| Page                 | Admin panel                      | API                                                   |
| -------------------- | -------------------------------- | ----------------------------------------------------- |
| Widgets              | editor                           | `Widget` create, update: editor                       |
| Delete widget        | admin                            | `Widget` delete: admin                                |
| Statistics           | editor                           | editor                                                |
| Resources            | editor                           | `Resource` update, delete: moderator or the owner     |
| Unique codes         | editor                           | editor                                                |
| Votes                | editor                           | `Vote` update, delete: editor or the owner            |
| Polygons (`/areas`)  | admin (page), editor (menu item) | `Area`: editor, see below                             |
| Tags, statuses       | editor                           | `Tag`, `Status`: editor                               |
| Comments             | editor                           | `Comment` update, delete: editor or the owner         |
| Submissions          | editor                           | `Submission` list, update, delete: editor             |
| Choice guide results | editor                           | `ChoicesGuideResult` list, delete: editor             |
| Notifications        | editor                           | `NotificationTemplate`, `NotificationMessage`: editor |
| Duplicate project    | admin                            | `Project` create and delete: admin                    |
| Export               | admin                            | `/project/:id/export`: admin                          |

## Known differences

- **Polygons and data layers:** the admin panel only lets admins open the polygons page, but the API lets editors create, change and delete areas and data layers. This is an accepted risk.
- **Role source:** the admin panel uses the role on project 1, the API the role on the project itself (see [Which role is used](#which-role-is-used)).

## Content Security Policy

Rights stop users from doing what their role does not allow; the Content Security Policy (CSP) limits what an injected script could do in the browser. The Helm chart sets it on the ingresses, configured under `contentSecurityPolicy` in `charts/openstad-headless/values.yaml`.

| Setting       | Default   | Meaning                                                                                                                                  |
| ------------- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `enabled`     | `true`    | `false` leaves the header off everywhere.                                                                                                |
| `reportOnly`  | `true`    | Sends `Content-Security-Policy-Report-Only`: violations show in the browser console but nothing is blocked. `false` enforces the policy. |
| `policy`      | see below | Policy for the cms ingress and the per-project ingresses the api-server creates.                                                         |
| `adminPolicy` | see below | Policy for the admin ingress. Empty leaves the header off the admin.                                                                     |

Both policies are rendered with `tpl`, so they can use the chart's urls, such as `{{ include "openstad.api.url" . }}` and `{{ include "openstad.image.url" . }}`. Per-project ingresses get a changed policy on their next update.

### Sites (`policy`)

Scripts and styles from the site itself, the API and `openstad-cdn.nl`; images from the image server; requests and forms to the API. On top of that, what the widget pages need when the policy is enforced:

- `style-src` and `style-src-elem` allow `'unsafe-inline'`, because the Apostrophe layout widget and the Trix editor add `<style>` elements. Scripts do not get `'unsafe-inline'`.
- `img-src` allows every map tile server the map widgets offer: PDOK, OpenStreetMap, CARTO and data.amsterdam.nl.
- `script-src` allows `https://www.youtube.com` and `frame-src` allows YouTube and Vimeo, for the enquete video question (YouTube iframe API) and video embeds.
- `frame-ancestors 'self'`, `object-src 'none'` and `base-uri 'self'`, as in the admin policy.

Per installation, add a project's custom CSS host to `style-src` and `style-src-elem`, and the hosts of analytics a project loads, such as `www.googletagmanager.com`.

The example on the admin's project settings page ("Beveiligingsheaders") is for external sites that embed widgets and is not kept in step with this policy.

### Admin (`adminPolicy`)

Differs from the site policy because the admin is one known application:

- `style-src` allows `'unsafe-inline'`, because React and Radix set `style` attributes. Scripts do not get `'unsafe-inline'`.
- `script-src` allows `blob:`: the widget preview loads the widget code from a `blob:` url instead of an inline script (`apps/admin-server/src/components/widget-preview.tsx`).
- `img-src` allows every map tile server the admin offers, because maps in the admin use the project's tile setting.
- `frame-ancestors 'self'`, `object-src 'none'`, `base-uri 'self'` and `form-action 'self'` make it stricter than the site policy.

The admin policy was tested enforced in Chrome against `next dev`, which additionally needs `'unsafe-eval'`; a production build needs no `eval`. New admin code must not add inline scripts, or the policy must change with it.

## Where the checks live

- Admin panel menu: `apps/admin-server/src/components/ui/sidenav.tsx`, `sidenav-project.tsx` (`HasAccess`).
- Admin panel page blocking: `apps/admin-server/src/middleware.ts` (`restrictedPaths`) and `apps/admin-server/src/lib/page-access.ts`.
- API model rights: the `auth` block of each model in `apps/api-server/src/models/`.
- API project config fields: `authorizeConfig` and `sanitizeAuthWrite` in `apps/api-server/src/models/Project.js`.
- API route checks: `apps/api-server/src/middleware/require-admin.js`, used in `routes/api/project.js` and `routes/api/tag.js`.
