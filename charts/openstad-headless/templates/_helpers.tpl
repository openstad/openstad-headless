{{/* vim: set filetype=mustache: */}}
{{/*
Expand the name of the chart.
*/}}
{{- define "openstad.name" -}}
{{- default .Chart.Name .Values.nameOverride | trunc 63 | trimSuffix "-" }}
{{- end }}

{{/*
Create a default fully qualified app name.
We truncate at 63 chars because some Kubernetes name fields are limited to this (by the DNS naming spec).
If release name contains chart name it will be used as a full name.
*/}}
{{- define "openstad.fullname" -}}
{{- if .Values.fullnameOverride }}
{{- .Values.fullnameOverride | trunc 63 | trimSuffix "-" }}
{{- else }}
{{- $name := default .Chart.Name .Values.nameOverride }}
{{- if contains $name .Release.Name }}
{{- .Release.Name | trunc 63 | trimSuffix "-" }}
{{- else }}
{{- printf "%s-%s" .Release.Name $name | trunc 63 | trimSuffix "-" }}
{{- end }}
{{- end }}
{{- end }}

{{- define "openstad.admin.secret.fullname" -}}
{{- if not .Values.secrets.existingSecret -}}
{{- printf "%s-admin-secret" (include "openstad.fullname" .) | trunc 63 | trimSuffix "-" -}}
{{- else -}}
{{ .Values.secrets.existingSecret }}
{{- end -}}
{{- end -}}

{{- define "openstad.pdf.secret.fullname" -}}
{{- if not .Values.secrets.existingSecret -}}
{{- printf "%s-pdf-secret" (include "openstad.fullname" .) | trunc 63 | trimSuffix "-" -}}
{{- else -}}
{{ .Values.secrets.existingSecret }}
{{- end -}}
{{- end -}}

{{- define "openstad.cdn.secret.fullname" -}}
{{- if not .Values.secrets.existingSecret -}}
{{- printf "%s-cdn-secret" (include "openstad.fullname" .) | trunc 63 | trimSuffix "-" -}}
{{- else -}}
{{ .Values.secrets.existingSecret }}
{{- end -}}
{{- end -}}

{{- define "openstad.adminer.fullname" -}}
{{- printf "%s-%s" (include "openstad.fullname" .) .Values.adminer.name | trunc 63 | trimSuffix "-" -}}
{{- end -}}

{{- define "openstad.auth.fullname" -}}
{{- printf "%s-%s" (include "openstad.fullname" .) .Values.auth.name | trunc 63 | trimSuffix "-" -}}
{{- end -}}

{{- define "openstad.database.credentialsSecret.fullname" -}}
{{- if not .Values.secrets.existingSecret -}}
{{- printf "%s-db-credentials" (include "openstad.fullname" .) | trunc 63 | trimSuffix "-" -}}
{{- else -}}
{{ .Values.secrets.existingSecret }}
{{- end -}}
{{- end -}}

{{- define "openstad.auth.databaseSecret.fullname" -}}
{{- if not .Values.secrets.existingSecret -}}
{{- printf "%s-auth-db" (include "openstad.fullname" .) | trunc 63 | trimSuffix "-" -}}
{{- else -}}
{{ .Values.secrets.existingSecret }}
{{- end -}}
{{- end -}}

{{- define "openstad.auth.secret.fullname" -}}
{{- if not .Values.secrets.existingSecret -}}
{{- printf "%s-auth-secret" (include "openstad.fullname" .) | trunc 63 | trimSuffix "-" -}}
{{- else -}}
{{ .Values.secrets.existingSecret }}
{{- end -}}
{{- end -}}

{{- define "openstad.cms.fullname" -}}
{{- printf "%s-%s" (include "openstad.fullname" .) .Values.cms.name | trunc 63 | trimSuffix "-" -}}
{{- end -}}

{{- define "openstad.cms.secret.fullname" -}}
{{- if not .Values.secrets.existingSecret -}}
{{- printf "%s-cms-secret" (include "openstad.fullname" .) | trunc 63 | trimSuffix "-" -}}
{{- else -}}
{{ .Values.secrets.existingSecret }}
{{- end -}}
{{- end -}}

{{- define "openstad.s3.secret.fullname" -}}
{{- if not .Values.secrets.existingSecret -}}
{{- printf "%s-s3-secret" (include "openstad.fullname" .) | trunc 63 | trimSuffix "-" -}}
{{- else -}}
{{ .Values.secrets.existingSecret }}
{{- end -}}
{{- end -}}

{{- define "openstad.passwordSecret.fullname" -}}
{{- if not .Values.secrets.existingSecret -}}
mysql-secret
{{- else -}}
{{ .Values.secrets.existingSecret }}
{{- end -}}
{{- end -}}

{{- define "openstad.admin.fullname" -}}
{{- printf "%s-%s" (include "openstad.fullname" .) .Values.admin.name | trunc 63 | trimSuffix "-" -}}
{{- end -}}


{{- define "openstad.api.fullname" -}}
{{- printf "%s-%s" (include "openstad.fullname" .) .Values.api.name | trunc 63 | trimSuffix "-" -}}
{{- end -}}

{{- define "openstad.image.fullname" -}}
{{- printf "%s-%s" (include "openstad.fullname" .) .Values.image.name | trunc 63 | trimSuffix "-" -}}
{{- end -}}

{{- define "openstad.image.secret.fullname" -}}
{{- if not .Values.secrets.existingSecret -}}
{{- printf "%s-image-secret" (include "openstad.fullname" .) | trunc 63 | trimSuffix "-" -}}
{{- else -}}
{{ .Values.secrets.existingSecret }}
{{- end -}}
{{- end -}}

{{- define "openstad.clusterIssuer.staging.fullname" -}}
    {{ .Values.clusterIssuer.stagingIssuerName }}
{{- end -}}

{{- define "openstad.clusterIssuer.prod.fullname" -}}
    {{ .Values.clusterIssuer.prodIssuerName }}
{{- end -}}

{{- define "openstad.clusterIssuer.name" -}}
{{- if .Values.clusterIssuer.useProdIssuer -}}
    {{ template "openstad.clusterIssuer.prod.fullname" . }}
{{- else -}}
    {{ template "openstad.clusterIssuer.staging.fullname" . }}
{{- end -}}
{{- end -}}

{{/*
Create chart name and version as used by the chart label.
*/}}
{{- define "openstad.chart" -}}
{{- printf "%s-%s" .Chart.Name .Chart.Version | replace "+" "_" | trunc 63 | trimSuffix "-" }}
{{- end }}

{{/*
Common labels
*/}}
{{- define "openstad.labels" -}}
helm.sh/chart: {{ include "openstad.chart" . }}
{{ include "openstad.selectorLabels" . }}
{{- if .Chart.AppVersion }}
app.kubernetes.io/version: {{ .Chart.AppVersion | quote }}
{{- end }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
{{- end }}

{{/*
Selector labels
*/}}
{{- define "openstad.selectorLabels" -}}
app.kubernetes.io/name: {{ include "openstad.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end }}

{{/*
    URL Creation
*/}}

{{- define "openstad.api.url" -}}
{{- if .Values.api.subdomain -}}
{{- if .Values.host.usewww -}}www.{{- end -}}{{ .Values.api.subdomain }}.{{ .Values.host.base }}
{{- else -}}
{{- if .Values.host.usewww -}}www.{{- end -}}{{ .Values.host.base }}
{{- end -}}
{{- end -}}


{{- define "openstad.auth.url" -}}
{{- if .Values.auth.subdomain -}}
{{- if .Values.host.usewww -}}www.{{- end -}}{{ .Values.auth.subdomain }}.{{ .Values.host.base }}
{{- else -}}
{{- if .Values.host.usewww -}}www.{{- end -}}{{ .Values.host.base }}
{{- end -}}
{{- end -}}

{{- define "openstad.admin.url" -}}
{{- if .Values.admin.customDomain -}}
{{ .Values.admin.customDomain }}
{{- else -}}
{{- if .Values.admin.subdomain -}}
{{- if .Values.host.usewww -}}www.{{- end -}}{{ .Values.admin.subdomain }}.{{ .Values.host.base }}
{{- else -}}
{{- if .Values.host.usewww -}}www.{{- end -}}{{ .Values.host.base }}
{{- end -}}
{{- end -}}
{{- end -}}

{{- define "openstad.cms.url" -}}
{{- if .Values.cms.subdomain -}}
{{- if .Values.host.usewww -}}www.{{- end -}}{{ .Values.cms.subdomain }}.{{ .Values.host.base }}
{{- else -}}
{{- if .Values.host.usewww -}}www.{{- end -}}{{ .Values.host.base }}
{{- end -}}
{{- end -}}

{{- define "openstad.cms.urlwithWww" -}}
www.{{ .Values.host.base }}
{{- end -}}

{{- define "openstad.cms.urlwithoutWww" -}}
{{ .Values.host.base }}
{{- end -}}


{{- define "openstad.image.url" -}}
{{- if .Values.image.subdomain -}}
{{- if .Values.host.usewww -}}www.{{- end -}}{{ .Values.image.subdomain }}.{{ .Values.host.base }}
{{- else -}}
{{- if .Values.host.usewww -}}www.{{- end -}}{{ .Values.host.base }}
{{- end -}}
{{- end -}}

{{- define "openstad.adminer.url" -}}
{{- if .Values.adminer.subdomain -}}
{{- if .Values.host.usewww -}}www.{{- end -}}{{ .Values.adminer.subdomain }}.{{ .Values.host.base }}
{{- else -}}
{{- if .Values.host.usewww -}}www.{{- end -}}{{ .Values.host.base }}
{{- end -}}
{{- end -}}

{{/*
    Fixed Secrets
*/}}
{{- define "openstad.session.fixedSecret" -}}
    {{ randAlphaNum 12 }}
{{- end -}}

{{/*
Create the name of the service account to use
*/}}
{{- define "openstad.serviceAccountName" -}}
{{- if .Values.serviceAccount.create }}
{{- default (include "openstad.fullname" .) .Values.serviceAccount.name }}
{{- else }}
{{- default "default" .Values.serviceAccount.name }}
{{- end }}
{{- end }}

{{- define "openstad.email.secret.fullname" -}}
{{- if not .Values.secrets.existingSecret -}}
{{- printf "%s-email-secret" (include "openstad.fullname" .) | trunc 63 | trimSuffix "-" -}}
{{- else -}}
{{ .Values.secrets.existingSecret }}
{{- end -}}
{{- end -}}

{{- define "openstad.api.secret.fullname" -}}
{{- if not .Values.secrets.existingSecret -}}
{{- printf "%s-api-secret" (include "openstad.fullname" .) | trunc 63 | trimSuffix "-" -}}
{{- else -}}
{{ .Values.secrets.existingSecret }}
{{- end -}}
{{- end -}}

{{- define "openstad.ratelimit.secret.fullname" -}}
{{- if not .Values.secrets.existingSecret -}}
{{- printf "%s-ratelimit-secret" (include "openstad.fullname" .) | trunc 63 | trimSuffix "-" -}}
{{- else -}}
{{ .Values.secrets.existingSecret }}
{{- end -}}
{{- end -}}

{{- define "openstad.session.secret.fullname" -}}
{{- if not .Values.secrets.existingSecret -}}
{{- printf "%s-session-secret" (include "openstad.fullname" .) | trunc 63 | trimSuffix "-" -}}
{{- else -}}
{{ .Values.secrets.existingSecret }}
{{- end -}}
{{- end -}}

{{- define "openstad.ipaddress.secret.fullname" -}}
{{- if not .Values.secrets.existingSecret -}}
{{- printf "%s-ipaddress-secret" (include "openstad.fullname" .) | trunc 63 | trimSuffix "-" -}}
{{- else -}}
{{ .Values.secrets.existingSecret }}
{{- end -}}
{{- end -}}

{{/*
    Ingress controller type (nginx or traefik)
*/}}
{{- define "openstad.ingress.type" -}}
{{- if and .Values.global .Values.global.ingress .Values.global.ingress.type -}}
{{- .Values.global.ingress.type -}}
{{- else -}}
nginx
{{- end -}}
{{- end -}}

{{/*
    Traefik middleware reference helper.
    Builds a single middleware ref: <namespace>-<name>@kubernetescrd
*/}}
{{- define "openstad.traefik.middlewareRef" -}}
{{- printf "%s-%s@kubernetescrd" .Release.Namespace .name -}}
{{- end -}}

{{/*
    Traefik middleware annotations per service.
    Each returns the full comma-separated middleware chain for that service.
*/}}

{{/*
    IP allowlist (list of IPs / CIDR ranges) for the admin ingress.
    Returns a comma-separated string, empty when no allowlist is configured.
*/}}
{{- define "openstad.admin.ingress.allowlist" -}}
{{- $allowlist := .Values.admin.ingress.allowlist | default dict -}}
{{- join "," (compact ($allowlist.sourceRange | default list)) -}}
{{- end -}}

{{/* CSP middleware prefix for a traefik chain, empty when the CSP is disabled. */}}
{{- define "openstad.traefik.middlewares.csp" -}}
{{- if and (include "openstad.csp.header" .) (include "openstad.csp.policy" .) -}}
{{- printf "%s-%s-content-security-policy@kubernetescrd," .Release.Namespace (include "openstad.fullname" .) -}}
{{- end -}}
{{- end -}}

{{/* Admin CSP middleware prefix for the admin traefik chain. */}}
{{- define "openstad.traefik.middlewares.adminCsp" -}}
{{- if and (include "openstad.csp.header" .) (include "openstad.csp.adminPolicy" .) -}}
{{- printf "%s-%s-admin-content-security-policy@kubernetescrd," .Release.Namespace (include "openstad.fullname" .) -}}
{{- end -}}
{{- end -}}

{{/* admin: [ip-allowlist +] security-headers + noindex + body-size-limit + compress */}}
{{- define "openstad.traefik.middlewares.admin" -}}
{{- $ns := .Release.Namespace -}}
{{- $fn := include "openstad.fullname" . -}}
{{- if include "openstad.admin.ingress.allowlist" . -}}
{{- printf "%s-%s-admin-ip-allowlist@kubernetescrd," $ns $fn -}}
{{- end -}}
{{- include "openstad.traefik.middlewares.adminCsp" . -}}
{{- printf "%s-%s-security-headers@kubernetescrd,%s-%s-security-headers-noindex@kubernetescrd,%s-%s-body-size-limit@kubernetescrd,%s-%s-compress-response@kubernetescrd" $ns $fn $ns $fn $ns $fn $ns $fn -}}
{{- end -}}

{{/* auth: security-headers + noindex + compress */}}
{{- define "openstad.traefik.middlewares.auth" -}}
{{- $ns := .Release.Namespace -}}
{{- $fn := include "openstad.fullname" . -}}
{{- printf "%s-%s-security-headers@kubernetescrd,%s-%s-security-headers-noindex@kubernetescrd,%s-%s-compress-response@kubernetescrd" $ns $fn $ns $fn $ns $fn -}}
{{- end -}}

{{/* api: security-headers + hsts + noindex + body-size-limit + compress */}}
{{- define "openstad.traefik.middlewares.api" -}}
{{- $ns := .Release.Namespace -}}
{{- $fn := include "openstad.fullname" . -}}
{{- printf "%s-%s-security-headers@kubernetescrd,%s-%s-security-headers-hsts@kubernetescrd,%s-%s-security-headers-noindex@kubernetescrd,%s-%s-body-size-limit@kubernetescrd,%s-%s-compress-response@kubernetescrd" $ns $fn $ns $fn $ns $fn $ns $fn $ns $fn -}}
{{- end -}}

{{/* image: security-headers + noindex + body-size-limit + compress */}}
{{- define "openstad.traefik.middlewares.image" -}}
{{- $ns := .Release.Namespace -}}
{{- $fn := include "openstad.fullname" . -}}
{{- printf "%s-%s-security-headers@kubernetescrd,%s-%s-security-headers-noindex@kubernetescrd,%s-%s-body-size-limit@kubernetescrd,%s-%s-compress-response@kubernetescrd" $ns $fn $ns $fn $ns $fn $ns $fn -}}
{{- end -}}

{{/* cms: security-headers + hsts + body-size-limit + compress */}}
{{- define "openstad.traefik.middlewares.cms" -}}
{{- $ns := .Release.Namespace -}}
{{- $fn := include "openstad.fullname" . -}}
{{- include "openstad.traefik.middlewares.csp" . -}}
{{- printf "%s-%s-security-headers@kubernetescrd,%s-%s-security-headers-hsts@kubernetescrd,%s-%s-body-size-limit@kubernetescrd,%s-%s-compress-response@kubernetescrd" $ns $fn $ns $fn $ns $fn $ns $fn -}}
{{- end -}}

{{/* createdIngresses: security-headers + hsts + body-size-limit + compress + www-redirect */}}
{{- define "openstad.traefik.middlewares.createdIngresses" -}}
{{- $ns := .Release.Namespace -}}
{{- $fn := include "openstad.fullname" . -}}
{{- include "openstad.traefik.middlewares.csp" . -}}
{{- printf "%s-%s-security-headers@kubernetescrd,%s-%s-security-headers-hsts@kubernetescrd,%s-%s-body-size-limit@kubernetescrd,%s-%s-compress-response@kubernetescrd,%s-%s-www-redirect@kubernetescrd" $ns $fn $ns $fn $ns $fn $ns $fn $ns $fn -}}
{{- end -}}

{{/*
    Content Security Policy header name, empty when contentSecurityPolicy is disabled.
*/}}
{{- define "openstad.csp.header" -}}
{{- $csp := .Values.contentSecurityPolicy | default dict -}}
{{- if $csp.enabled -}}
{{- ternary "Content-Security-Policy-Report-Only" "Content-Security-Policy" (ne $csp.reportOnly false) -}}
{{- end -}}
{{- end -}}

{{/*
    Content Security Policy value, with templates such as the api and image urls rendered.
*/}}
{{- define "openstad.csp.policy" -}}
{{- tpl (.Values.contentSecurityPolicy.policy | default "") . | replace "\n" " " | trim -}}
{{- end -}}

{{/*
    Content Security Policy value for the admin-server, rendered like openstad.csp.policy.
*/}}
{{- define "openstad.csp.adminPolicy" -}}
{{- tpl (.Values.contentSecurityPolicy.adminPolicy | default "") . | replace "\n" " " | trim -}}
{{- end -}}

{{/*
    nginx annotations with the CSP header appended to the configuration-snippet.
    Usage: include "openstad.nginx.annotationsWithCsp" (dict "root" $ "annotations" .Values.cms.ingress.annotations)
    Returns the annotations as a dict in YAML.
*/}}
{{- define "openstad.nginx.annotationsWithCsp" -}}
{{- $annotations := deepCopy (.annotations | default dict) -}}
{{- $header := include "openstad.csp.header" .root -}}
{{- $policy := ternary .policy (include "openstad.csp.policy" .root) (hasKey . "policy") -}}
{{- if and $header $policy -}}
{{- $key := "nginx.ingress.kubernetes.io/configuration-snippet" -}}
{{- $snippet := get $annotations $key | default "" -}}
{{- if and $snippet (not (hasSuffix "\n" $snippet)) -}}
{{- $snippet = printf "%s\n" $snippet -}}
{{- end -}}
{{- $_ := set $annotations $key (printf "%smore_set_headers \"%s: %s\";\n" $snippet $header $policy) -}}
{{- end -}}
{{- if $annotations -}}
{{- toYaml $annotations -}}
{{- end -}}
{{- end -}}

{{/*
    Compute annotations for dynamically created ingresses (passed as JSON env var).
    When traefik, returns a dict with the traefik middleware annotation.
    When nginx, returns the user-provided annotations from values.
*/}}
{{- define "openstad.createdIngresses.annotations" -}}
{{- if eq (include "openstad.ingress.type" .) "traefik" -}}
{{- $user := .Values.api.createdIngresses.annotations | default dict -}}
{{- $traefik := dict "traefik.ingress.kubernetes.io/router.middlewares" (include "openstad.traefik.middlewares.createdIngresses" .) -}}
{{- mustMergeOverwrite $user $traefik | toJson -}}
{{- else -}}
{{- include "openstad.nginx.annotationsWithCsp" (dict "root" . "annotations" .Values.api.createdIngresses.annotations) | fromYaml | toJson -}}
{{- end -}}
{{- end -}}