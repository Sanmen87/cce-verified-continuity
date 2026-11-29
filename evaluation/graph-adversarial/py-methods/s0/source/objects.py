def execute():
    return 100

class Base:
    def execute(self):
        return 1
    def helper(self):
        return self.execute()

class Child(Base):
    def execute(self):
        return 2
    def run(self):
        return self.execute() + self.helper()

class Other:
    def execute(self):
        return 3
    def bare(self):
        return execute()
    def rebound(self, callback):
        self = callback
        return self.execute()

def dynamic(receiver):
    return receiver.execute()
