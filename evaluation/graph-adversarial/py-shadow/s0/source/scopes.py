def route():
    return 10

def outer():
    def route():
        return 20
    return route()

def parameter(route):
    return route()

def recurse(recurse):
    return recurse()

def recursion(n):
    if n == 0:
        return 1
    return recursion(n - 1)

def rebind(callback):
    route = callback
    return route()

def ordinary():
    return route()
