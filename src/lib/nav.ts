/**
 * True once the visitor has left the home page inside the site (client
 * navigation). Then "back" can use the browser history and find the home
 * page as it was (filters, view, scroll). After a direct visit to a route
 * page, there is no such history entry.
 */
let leftHome = false;

export const markLeftHome = () => {
  leftHome = true;
};

export const cameFromHome = () => leftHome;
