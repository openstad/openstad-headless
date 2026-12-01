const express = require('express');
const rateLimiter = require('@openstad-headless/lib/rateLimiter');
const loginCodeService = require('../../services/login-code');

let router = express.Router({ mergeParams: true });

router
  .route('/project/:projectId/login-code')
  .post(
    rateLimiter({ message: { status: 'too_many_requests' } }),
    async function (req, res, next) {
      res.set('Cache-Control', 'no-store');
      try {
        const code = req.body && req.body.code;
        const parsed = loginCodeService.parseLoginCode(code);
        if (!parsed || !req.project || parsed.projectId !== req.project.id) {
          return res.status(400).json({ status: 'invalid_request' });
        }

        const result = await loginCodeService.consumeLoginCode({
          code,
          project: req.project,
        });
        if (!result.ok) {
          console.log(
            `[${new Date().toISOString()}][login-code] refused: projectId=${req.project.id} reason=${result.reason}`
          );
          return res.status(400).json({ status: 'invalid_code' });
        }

        return res.json({
          jwt: result.jwt,
          expireOnClose: result.expireOnClose,
        });
      } catch (err) {
        return next(err);
      }
    }
  );

module.exports = router;
