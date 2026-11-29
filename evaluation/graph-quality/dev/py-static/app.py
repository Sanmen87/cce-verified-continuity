from maths import normalize as clean

def run(value):
    return clean(value) + clean(value)

def outer(value):
    def clean(item):
        return item + 1
    return clean(value)

def shadow(clean):
    return clean(3)
