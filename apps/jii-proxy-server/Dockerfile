FROM nginx:1.31.10@sha256:a786635fd3c7b9a57ea089ab1c0713e510f3b548b65fe699ce3d59e4a926b37e
RUN apt-get update && apt-get upgrade -y && rm -rf /var/lib/apt/lists/*
# Run as the image's unprivileged nginx user (the server listens on 8080, so it
# needs no root). The entrypoint renders the template into conf.d at startup,
# and nginx needs its pid file and cache to be writable.
RUN sed -i -e '/^user /d' -e 's,^pid .*,pid /tmp/nginx.pid;,' /etc/nginx/nginx.conf \
    && chown -R nginx:nginx /var/cache/nginx /etc/nginx/conf.d
COPY apps/jii-proxy-server/nginx.conf.template /etc/nginx/templates/default.conf.template
USER nginx
