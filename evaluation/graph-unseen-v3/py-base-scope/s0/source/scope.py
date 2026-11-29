class Parent:
    def calculate(self):
        return 10

def bind(Parent):
    class Local(Parent):
        def run(self):
            return self.calculate()
    return Local

class Child(Parent):
    class Parent:
        def calculate(self):
            return 99
    def run(self):
        return self.calculate()

def outside(receiver):
    return receiver.calculate()
