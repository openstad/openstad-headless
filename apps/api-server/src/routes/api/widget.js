const express = require('express');
const router = express.Router({ mergeParams: true });
const auth = require('../../middleware/sequelize-authorization-middleware');
const db = require('../../db');
const rateLimiter = require('@openstad-headless/lib/rateLimiter');
const getWidgetSettings = require('../widget/widget-settings');
const createError = require('http-errors');
const { snapshotWidgetVersion } = require('../../services/widget-version');
router.all('*', function (req, res, next) {
  req.scope = [];
  return next();
});

// list widgets
// --------------
router
  .route('/')
  .all(function (req, res, next) {
    let { dbQuery } = req;
    dbQuery.where = {
      projectId: req.params.projectId,
      ...req.queryConditions,
    };
    db.Widget.scope(...req.scope)
      .findAndCountAll(dbQuery)
      .then(function (result) {
        const { rows } = result;
        req.results = rows;
        return next();
      })
      .catch(next);
  })

  // list
  .get(auth.useReqUser)
  .get(function (req, res, next) {
    return res.json(req.results);
  })

  // Create widget
  .post(auth.can('Widget', 'create'))
  .post(auth.useReqUser)
  .post(rateLimiter(), async function (req, res, next) {
    try {
      const widget = req.body;
      if (
        typeof widget.description !== 'string' ||
        !widget.description.trim() ||
        widget.description.length > 255
      ) {
        return next(createError(400, 'Invalid widget description'));
      }

      const projectId = req.params.projectId;
      // Get the project to generate default config
      const project = await db.Project.scope('includeAreas').findOne({
        where: { id: projectId },
      });

      if (!project) {
        return next(new Error('Project not found'));
      }

      // Get widget settings and generate default config
      const widgetSettings = getWidgetSettings();
      const widgetDefinition = widgetSettings[widget.type];

      if (!widgetDefinition) {
        return next(new Error('Invalid widget type'));
      }

      let widgetConfig = {};
      try {
        // Clone to avoid mutating the shared widget definition object.
        widgetConfig = JSON.parse(
          JSON.stringify(widgetDefinition.defaultConfig || {})
        );
        if (widgetConfig && typeof widgetConfig === 'object') {
          widgetConfig.projectId = projectId;
        }
      } catch (err) {
        console.log('Error generating widget config', err);
      }

      const createdWidget = await db.Widget.create({
        projectId,
        description: widget.description,
        type: widget.type,
        config: widgetConfig,
      });

      return res.json(createdWidget);
    } catch (err) {
      return next(err);
    }
  });

// Multiple widget routes
// -------------------------

// Delete multiple widgets
router
  .route('/delete')
  .delete(auth.useReqUser)
  .delete(rateLimiter(), async function (req, res, next) {
    let ids = req.body.ids;

    if (!ids || !Array.isArray(ids)) {
      return next(new Error('Invalid request: ids must be an array'));
    }

    ids = ids.filter((id) => Number.isInteger(id));
    if (ids.length === 0) {
      return next(new Error('Invalid request: no valid ids provided'));
    }

    try {
      const widgets = await db.Widget.scope(...req.scope).findAll({
        where: { id: ids, projectId: req.params.projectId },
      });

      if (widgets.length === 0) {
        return res
          .status(404)
          .json({ error: 'No widgets found for the provided IDs' });
      }

      for (const widget of widgets) {
        if (!widget.can || !widget.can('delete', req.user)) {
          return next(
            createError(403, `You cannot delete widget with ID ${widget.id}`)
          );
        }
      }

      await db.Widget.destroy({
        where: { id: widgets.map((widget) => widget.id) },
      });

      res.json({ message: 'Widgets deleted successfully' });
    } catch (error) {
      next(error);
    }
  });

// Duplicate multiple widgets
router
  .route('/duplicate')
  .post(auth.useReqUser)
  .post(rateLimiter(), async function (req, res, next) {
    let ids = req.body.ids;
    const projectId = req.params.projectId;

    if (!ids || !Array.isArray(ids)) {
      return next(new Error('Invalid request: ids must be an array'));
    }

    ids = ids.filter((id) => Number.isInteger(id));
    if (ids.length === 0) {
      return next(new Error('Invalid request: no valid ids provided'));
    }

    try {
      const widgets = await db.Widget.scope(...req.scope).findAll({
        where: { id: ids, projectId: req.params.projectId },
      });

      if (widgets.length === 0) {
        return res
          .status(404)
          .json({ error: 'No widgets found for the provided IDs' });
      }

      for (const widget of widgets) {
        if (!widget.can || !widget.can('create', req.user)) {
          return next(
            createError(403, `You cannot duplicate widget with ID ${widget.id}`)
          );
        }
      }

      const duplicatedWidgets = await Promise.all(
        widgets.map((widget) => {
          return db.Widget.create({
            projectId,
            description: widget?.description || '',
            type: widget.type,
            config: widget?.config || '{}',
          });
        })
      );

      res.json(duplicatedWidgets);
    } catch (error) {
      next(error);
    }
  });

// one widget routes: get widget
// -------------------------
router
  .route('/:id') //(\\d+)
  .all(function (req, res, next) {
    const id = req.params.id;
    // Roles are resolved per project, so scope the lookup
    let query = { where: { id, projectId: req.params.projectId } };

    db.Widget.scope(...req.scope)
      .findOne(query)
      .then((found) => {
        if (!found) {
          return next(createError(404, 'Widget not found'));
        }
        req.results = found;
        req.widget = req.results; // middleware expects this to exist
        next();
      })
      .catch(next);
  })

  .get(auth.useReqUser)
  .get(function (req, res, next) {
    const widget = req.widget;
    res.json(widget);
  })

  .put(auth.useReqUser)
  .put(rateLimiter(), async function (req, res, next) {
    try {
      const widget = req.widget;
      if (!(widget && widget.can && widget.can('update', req.user)))
        return next(createError(403, 'You cannot update this widget'));

      const config = { ...widget.config, ...(req.body?.config || {}) };
      const description = req.body?.description ?? widget.description;
      const result = await db.sequelize.transaction(async (transaction) => {
        const updated = await widget.update(
          { config, description },
          { transaction }
        );
        await snapshotWidgetVersion(updated, req.user, {}, { transaction });
        return updated;
      });

      return res.json(result);
    } catch (err) {
      return next(err);
    }
  })

  // delete widget
  // ---------
  .delete(auth.useReqUser)
  .delete(function (req, res, next) {
    const widget = req.results;
    if (!(widget && widget.can && widget.can('delete', req.user)))
      return next(createError(403, 'You cannot delete this widget'));

    widget
      .destroy()
      .then(() => {
        res.json({ widget: 'deleted' });
      })
      .catch(next);
  });

module.exports = router;
