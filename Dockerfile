# Simple static file server for the Boxcars card game.
# Serves index.html, style.css, and script.js over HTTP.
FROM nginx:alpine

# Copy the site into nginx's default web root.
COPY index.html /usr/share/nginx/html/index.html
COPY style.css  /usr/share/nginx/html/style.css
COPY script.js  /usr/share/nginx/html/script.js

EXPOSE 80

# nginx:alpine already runs the server by default (CMD ["nginx", "-g", "daemon off;"]).
